# Shop categories for the Felicity catalogue

Status: proposed on 30 November 2026. Nothing here is confirmed by the owner. Each decision is marked as a recommendation to confirm.

## What this is based on

- The 141-product research catalogue in `Product Catalogue/Wix Publishing Prep` (17 research folders). Prices, stock and publish decisions are the owner's and are not repeated here.
- The 32 products published in the live Wix store on 30 November.
- Not used: `2026.6 E. dealer price list with system pictures update.pdf`. It could not be read with the tools available, so kit contents are not covered. Complete systems in it are the likely source for the kit list (#28).

## Why the research folders are not the shop menu

The research folders follow Felicity's own groups: 10 of the 17 hold lithium batteries (nine series folders, FLA, FLB, FLH, FLS, LPBA, LPBF, LUX-X, LUX-Y and HOPE, plus a 10-product "Lithium batteries" pick), and two are combiner boxes of two products each. A buyer does not shop by series. The shop menu should follow what the buyer is looking for, with series, voltage and power as filters.

## Recommended categories

| # | Category | Address | Live now | In the catalogue | Show at launch |
|---|---|---|---|---|---|
| 1 | Off-grid inverters | `off-grid-inverters` | 10 | 15 | Yes |
| 2 | Hybrid inverters | `hybrid-inverters` | 8 | 17 | Yes, if the owner confirms stock (see below) |
| 3 | Lithium batteries | `lithium-batteries` | 9 | 98 | Yes |
| 4 | Gel batteries | `gel-batteries` | 3 | 3 | Yes |
| 5 | Solar panels | `solar-panels` | 2 | 2 | Yes |
| 6 | Solar kits | `solar-kits` | 0 | 0 | Hidden until the owner's kit list is in |
| 7 | Combiner boxes | `combiner-boxes` | 0 | 4 | Hidden until published |

Five categories at launch fit one row of tabs on a phone. Each address must be the one Wix really uses, with no `-1` ending.

Held back until stocked, so they stay out of the menu: commercial storage cabinets (2 models), and the models that need their type checked first: LUX-X (2), LUX-Y (1) and HOPE1000 (a portable power product, to confirm).

## Filters, not categories

These go in the filter panel and need to be stored as structured fields in Wix (see the field list below):

- Power in kW (inverters)
- Battery voltage: 12 V, 24 V, 48 V, high voltage
- Phase: single or three (hybrid inverters)
- Capacity in kWh (batteries)
- Series (batteries), for example LPBA or LPBF

Why: a shopper with a 48 V system needs the 48 V batteries across series. A category per series would split those batteries across several menu entries.

## Where the 32 live products belong

- Off-grid inverters (10): IVCM LV, IVCM PRO, IVCM P1G2, IVEM3~5048-SALV, IVEM3024, IVEM4024-II, IVEM4024-SAII, IVEM6048-II, IVEM6048-SAII, IVEM8~12048-II
- Hybrid inverters (8): IVAM6048P1G1, IVAM8048P1G1, IVAM12048P1G1, IVGM P1G1, IVGM LP2G1, IVGM HP3G3, T-REX-10KLP3G01, T-REX-10KHP3G01
- Lithium batteries (9): LPBA48100-OL, LPBA48300TG1, LPBA48350TG1, LPBF24100-M, LPBF24300, LPBF48100-M, LPBF48200-A, LPBF48200-H, LPBF48250–300
- Gel batteries (3): G12V100AH, G12V150AH, G12V200AH
- Solar panels (2): EM620W, GK-1-72HTBD-580M

The store's own category pages are all empty today. Assigning these products is a step in the Wix dashboard.

## Differences to resolve

1. Three Wix categories have a `-1` ending: `off-grid-inverters-1`, `lithium-batteries-1`, `gel-batteries-1`. Wix adds a number when the plain address was already used, possibly by a category that was later deleted. The operator removes the old one and sets the plain address.
2. The launch list in the code names `lead-acid-batteries`, but the store has `gel-batteries` and all three products are gel. Recommendation: use Gel batteries.
3. The code launch list has no Hybrid inverters, but the store has eight hybrid products published.
4. `AGENTS.md` says the launch range is off-grid only and hybrid is hidden until stocked. The owner has published eight hybrid products anyway. Confirm whether they are in stock. If not, unpublish them or keep the category hidden.

## Wix fields the filters need

Per product: kW, battery voltage, phase, capacity in kWh and series. They do not exist as structured fields today. Without them, filters cannot be built, and the product pages cannot show comparable specs on cards.

## Out of scope

- Prices, stock and which of the 141 models to publish.
- Kit contents and kit names.
- Changing the Wix store. Every change in it is an operator step.
- The menu and brand-list code changes, which come in their own pull request once these categories are confirmed.
