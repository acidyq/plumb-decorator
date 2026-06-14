/* =========================================================================
   Embedded Furniture Database
   All dimensions are real-world inches, parsed from product spec sheets.
   Canvas bounding boxes resolve to pixels dynamically via the global
   scaling factor:  px = real_inches * ratio

   `short` is the compact label drawn inside the box on the plan; the full
   `name` and dimensions live in the sidebar catalog.
   ========================================================================= */

const FURNITURE_DATA = {
  categories: [
    {
      name: "Seating & Living Room",
      items: [
        {
          id: "lavenhorne_sofa",
          name: "Lavenhorne Reclining Sofa (3-Seater)",
          short: "Sofa",
          width_in: 87.0,
          depth_in: 42.0,
          height_in: 43.0,
          reclined_depth_in: 69.0,
          notes: 'Distance between arms: 70.00"',
        },
        {
          id: "reclining_loveseat",
          name: "Reclining Loveseat (2-Seater)",
          short: "Loveseat",
          width_in: 77.0,
          depth_in: 42.0,
          height_in: 43.0,
          reclined_depth_in: 69.0,
          notes: 'Wall clearance needed: 3.00"',
        },
        {
          id: "entertainment_center",
          name: "Entertainment Center / TV Stand",
          short: "TV Stand",
          width_in: 60.0,
          depth_in: 14.8,
          height_in: 24.33,
          notes: 'Assembled max width: 94.25"',
        },
        {
          id: "bookshelf",
          name: "Bookshelf",
          short: "Bookshelf",
          width_in: 23.6,
          depth_in: 11.8,
          height_in: 62.2,
        },
      ],
    },
    {
      name: "Tables Set (Schulyr Set)",
      items: [
        {
          id: "cocktail_table",
          name: "Cocktail Table (Coffee Table)",
          short: "Coffee Table",
          width_in: 47.63,
          depth_in: 25.5,
          height_in: 18.0,
        },
        {
          id: "cocktail_shelf",
          name: "Cocktail Table Lower Shelf",
          short: "Cocktail Shelf",
          width_in: 47.0,
          depth_in: 23.88,
          height_in: 12.25,
        },
        {
          id: "end_tables",
          name: "End Tables (Includes 2)",
          short: "End Table",
          width_in: 23.88,
          depth_in: 25.5,
          height_in: 24.0,
        },
        {
          id: "end_shelf",
          name: "End Table Lower Shelf",
          short: "End Shelf",
          width_in: 23.0,
          depth_in: 23.88,
          height_in: 17.88,
        },
      ],
    },
    {
      name: "Bedroom",
      items: [
        {
          id: "queen_bed",
          name: "Queen Bed",
          short: "Queen Bed",
          width_in: 64.1,
          depth_in: 84.0,
          height_in: 44.5,
          notes: "64.1\" W × 84\" L footprint (incl. headboard).",
        },
        {
          id: "dresser",
          name: "Dresser",
          short: "Dresser",
          width_in: 34.0,
          depth_in: 18.0,
          height_in: 49.5,
        },
      ],
    },
    {
      name: "Office",
      items: [
        {
          id: "office_desk",
          name: "Office Desk",
          short: "Desk",
          width_in: 62.99,
          depth_in: 27.55,
          height_in: 29.52,
        },
        {
          id: "desk_chair",
          name: "Desk Chair",
          short: "Chair",
          width_in: 27.1,
          depth_in: 26.2,
        },
      ],
    },
  ],
};
