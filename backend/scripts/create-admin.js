#!/usr/bin/env node
// Bootstrap a manager (admin) account from the command line.
//
//   npm run create-admin -- <email> "<Full Name>" [phone]
//
// Prompts for a password (hidden), bcrypt-hashes it, and inserts a manager row.
// Useful for creating the very first login when there is no UI access yet.

const readline = require('readline');
const bcrypt = require('bcrypt');
const { pool } = require('../src/db');

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = true;
    // Let the prompt and line breaks through; mask each typed character.
    rl._writeToOutput = function (str) {
      if (!rl.stdoutMuted) return rl.output.write(str);
      if (str.includes(question) || str === '\r\n' || str === '\n' || str === '\r') rl.output.write(str);
      else rl.output.write('*');
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const email = process.argv[2];
  const fullName = process.argv[3];
  const phone = process.argv[4] || null;

  if (!email || !fullName) {
    console.error('Usage: npm run create-admin -- <email> "<Full Name>" [phone]');
    process.exit(1);
  }

  const password = await promptHidden('Password (min 8 chars): ');
  if (!password || password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO managers (email, password_hash, full_name, phone)
       VALUES ($1, $2, $3, $4) RETURNING id, email, full_name`,
      [email, hash, fullName, phone]
    );
    console.log(`Created manager #${rows[0].id}: ${rows[0].full_name} <${rows[0].email}>`);
  } catch (err) {
    if (err.code === '23505') {
      console.error(`A manager with email "${email}" already exists.`);
      process.exitCode = 1;
    } else {
      console.error('Failed to create manager:', err.message);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main();
