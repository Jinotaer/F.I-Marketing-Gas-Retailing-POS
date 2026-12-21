# DESIGN.md: F.I Marketing / Gas Retailing Desktop POS

## Product & Surface Mode
- **Mode**: Operate (desktop POS, cylinder space tracking, truck delivery reconciliation, B2B billing, owner financials).
- **Brand Identity**: Derived directly from `src/assets/logo.png` (F.I Marketing / Gas Retailing — Distributor of Industrial & Medical Gases).

## Brand Color System (Logo-Derived + Semantic State)
- **Core Brand Palette (2 cores + 1 accent)**:
  - **Primary — Deep Industrial Navy**: `#073972` (`hsl(212 88% 24%)`) — primary CTAs, active period toggles, revenue bars, and full-stock fill bars.
  - **Secondary — Cryogenic Azure**: `#0684C6` (`hsl(201 94% 41%)`) — focus rings, B2B channel highlights, and secondary data markers.
  - **Accent — Medical Teal**: `#06B2BC` (`hsl(184 94% 38%)`) — used sparingly for medical-grade indicators and empty-space markers.
- **Light Mode (Default for daytime depot/counter lighting)**:
  - Sidebar surface: `#F8FAFC`
  - Main canvas: `#F9FBFD`
  - Card surface: `#FFFFFF` with `1px solid #DCE4EE` hairline border
  - Foreground ink: `#0B1F3A` (14:1+ contrast on white)
  - Muted ink: `#52647A` (passes WCAG AA 4.5:1+ on white)
- **Dark Mode (Working toggle in top bar)**:
  - Sidebar surface: `#0A1525`
  - Main canvas: `#07101C`
  - Card surface: `#0D1B2E` with `1px solid #23364F` hairline border
  - Primary action: `#14B8E4` with `#051322` ink
- **Semantic State Palette (real state indicators only)**:
  - Success / Paid / Balanced / Active: Emerald (`#059669` / `#10B981`)
  - Warning / Pending Proof / Low Stock: Amber (`#D97706` / `#F59E0B`)
  - Destructive / Missing Tanks / Overflow / Void: Rose-Red (`#DC2626` / `#EF4444`)

## Typography, Elevation & Motion
- **Typography**: Single crisp sans-serif (`Inter`, system-ui) with `tabular-nums` for aligned PHP currency and cylinder counts; monospace reserved for receipt numbers, PINs, and batch/lot codes.
- **Elevation & Radius**: Hairline `1px` borders define card structure; `12px` (`rounded-xl`) cards, `8px` (`rounded-lg`) controls, pills reserved for compact status badges.
- **Motion**: `150ms` state transitions only; zero decorative loops or pulsing dots.
