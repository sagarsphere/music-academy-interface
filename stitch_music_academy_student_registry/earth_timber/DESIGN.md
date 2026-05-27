---
name: Earth & Timber
colors:
  surface: '#fff8f5'
  surface-dim: '#e5d8d0'
  surface-bright: '#fff8f5'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#fff1e9'
  surface-container: '#f9ebe4'
  surface-container-high: '#f3e6de'
  surface-container-highest: '#ede0d9'
  on-surface: '#211a16'
  on-surface-variant: '#53443a'
  inverse-surface: '#362f2a'
  inverse-on-surface: '#fceee7'
  outline: '#857468'
  outline-variant: '#d8c2b5'
  surface-tint: '#8c4f1b'
  primary: '#8b4f1b'
  on-primary: '#ffffff'
  primary-container: '#a96731'
  on-primary-container: '#0c0300'
  inverse-primary: '#ffb781'
  secondary: '#78583f'
  on-secondary: '#ffffff'
  secondary-container: '#fdd1b3'
  on-secondary-container: '#795840'
  tertiary: '#206489'
  on-tertiary: '#ffffff'
  tertiary-container: '#3f7da3'
  on-tertiary-container: '#00060c'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdcc5'
  primary-fixed-dim: '#ffb781'
  on-primary-fixed: '#301400'
  on-primary-fixed-variant: '#6f3803'
  secondary-fixed: '#ffdcc4'
  secondary-fixed-dim: '#e8bea0'
  on-secondary-fixed: '#2c1604'
  on-secondary-fixed-variant: '#5e402a'
  tertiary-fixed: '#c8e6ff'
  tertiary-fixed-dim: '#92cdf7'
  on-tertiary-fixed: '#001e2e'
  on-tertiary-fixed-variant: '#004c6d'
  background: '#fff8f5'
  on-background: '#211a16'
  surface-variant: '#ede0d9'
typography:
  headline-lg:
    fontFamily: Lexend
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
  headline-md:
    fontFamily: Lexend
    fontSize: 24px
    fontWeight: '500'
    lineHeight: 32px
  body-lg:
    fontFamily: Lexend
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Lexend
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: Lexend
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.5px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 16px
  margin: 24px
---

# Earth & Timber Design System

## Brand & Style
The "Earth & Timber" brand identity is rooted in reliability, warmth, and organic professionalism. The aesthetic follows a **Corporate / Modern** style but leans into a naturalistic color palette to evoke a sense of grounded stability and craftsmanship. 

The target audience consists of professionals who value quality and longevity over fleeting trends. The UI should feel substantial and deliberate, moving away from sterile tech aesthetics toward something more approachable and human-centric. It prioritizes clarity and a balanced composition that suggests a premium, well-built experience.

## Colors
The color palette is inspired by natural materials—wood, clay, and deep water—to create a sophisticated yet warm environment.

*   **Primary (#a96731):** A rich, roasted timber tone used for primary actions and brand emphasis.
*   **Secondary (#937056):** A soft earth tone used for supporting elements and subtle accents.
*   **Tertiary (#005478):** A deep slate blue that provides a cool contrast to the warm earth tones, ideal for informational highlights or interactive variety.
*   **Neutral (#7f756f):** A warm taupe-gray that ensures the interface feels cohesive and avoids the harshness of pure black or cold grays.

The system uses a **Light** color mode with high-fidelity color reproduction, ensuring that the semantic hierarchy remains clear and accessible.

## Typography
The system utilizes **Lexend** across all levels. Lexend was designed specifically to reduce visual stress and improve reading proficiency, making it the perfect choice for an accessible, professional interface.

*   **Headlines:** Set in Lexend with medium to semi-bold weights to establish a clear hierarchy.
*   **Body Text:** Lexend at 14px and 16px ensures excellent legibility with generous line heights.
*   **Labels:** Small caps or slightly tracked-out Lexend is used for functional UI elements like button text and tags.

On mobile devices, headlines scale down to ensure they remain within the viewport without excessive wrapping, while body text maintains its size to preserve readability.

## Layout & Spacing
The layout philosophy is based on a **Fluid Grid** system that responds to the screen width while maintaining consistent internal rhythms. 

*   **Grid:** A 12-column grid is used for desktop, transitioning to 8 columns for tablets and 4 columns for mobile.
*   **Rhythm:** An 8px baseline grid (defined by a spacing factor of 2) governs all padding and margins, ensuring a mathematical harmony between elements.
*   **Adaptation:** Mobile layouts utilize 16px side margins to maximize content area, while desktop layouts expand to 24px or 32px margins to feel more spacious and premium.

## Elevation & Depth
Depth is conveyed through **Tonal Layers** and soft, ambient shadows. Rather than using harsh black shadows, the system uses low-opacity shadows tinted with the neutral color (#7f756f) to maintain the "Earth & Timber" warmth.

*   **Level 1:** Flat surfaces with a subtle 1px border using the neutral tone.
*   **Level 2:** Soft shadows for cards and interactive components to indicate lift.
*   **Level 3:** More pronounced depth for modals and dropdowns to separate them from the main content plane.

## Shapes
The design language uses a **Rounded** approach (Level 2). This provides a friendly, approachable feel that complements the Lexend typeface.

*   **Standard Components:** Buttons and input fields use a 0.5rem (8px) corner radius.
*   **Large Components:** Cards and containers use a 1rem (16px) corner radius.
*   **Extra Large:** Modals or featured sections use a 1.5rem (24px) corner radius.

## Components
*   **Buttons:** Primary buttons are filled with the Primary color (#a96731) and use white or high-contrast cream text. Secondary buttons use an outline style with the Secondary color.
*   **Inputs:** Fields use a 1px border in the neutral tone, shifting to the primary color on focus. The 8px (Level 2) rounding is applied.
*   **Cards:** Cards feature a soft Level 1 shadow and a 16px (rounded-lg) corner radius.
*   **Chips & Tags:** Small, pill-shaped elements using secondary or tertiary background tints to categorize content without overwhelming the primary actions.
*   **Selection Controls:** Checkboxes and radio buttons use the primary color for the selected state, maintaining the 8px rounding principle where applicable.