/* Building B labs — geometry traced from sheet 100_B (entrance floor plan, 1:50).
   Coordinates below are pixels of a 40dpi render of that sheet; 1 px = 0.03175 m.
   Tags, names and areas are read from the sheet's text layer. */
(function () {
  const PX = 0.03175, OX = 745, OY = 345;           // px -> m, origin = NW corner of building
  const W = (3640 - 745) * PX, D = (1245 - 345) * PX; // ~92 m x ~29 m
  // slanted north facade of the tall labs
  const yt = x => 480 - 0.0961 * (x - 1030);
  const north = (a, b) => [[a, yt(a)], [b, yt(b)], [b, 800], [a, 800]];
  const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];

  const TYPES = {
    robotics:   { label: 'רובוטיקה',          icon: 'bot' },
    pneumatics: { label: 'פניאומטיקה',        icon: 'air' },
    drones:     { label: 'רחפנים',            icon: 'drone' },
    hydraulics: { label: 'הידראוליקה',        icon: 'drop' },
    engines:    { label: 'מנועים',            icon: 'gear' },
    physics:    { label: 'פיזיקה',            icon: 'atom' },
    computers:  { label: 'מחשבים',            icon: 'pc' },
    energy:     { label: 'אנרגיה',            icon: 'bolt' },
    control:    { label: 'חשמל ובקרה',        icon: 'dial' },
    electronics:{ label: 'אלקטרוניקה',        icon: 'chip' },
    learning:   { label: 'למידה מתקדמת',      icon: 'spark' }
  };

  // wing: 'n' = north row (as drawn, top of sheet), 's' = south row
  const LABS = [
    { id: '219', name: 'מעבדת רובוטיקה',        type: 'robotics',   area: 83.41,  wing: 'n', tall: true, poly: north(1030, 1315) },
    { id: '218', name: 'מעבדת פניאומטיקה',      type: 'pneumatics', area: 90.45,  wing: 'n', tall: true, poly: north(1315, 1580) },
    { id: '221', name: 'מעבדת רחפנים',          type: 'drones',     area: 97.49,  wing: 'n', tall: true, poly: north(1580, 1865) },
    { id: '220', name: 'מעבדת הידראוליקה',      type: 'hydraulics', area: 104.53, wing: 'n', tall: true, poly: north(1865, 2155) },
    { id: '217', name: 'מעבדת מנועים',          type: 'engines',    area: 111.42, wing: 'n', tall: true, poly: north(2155, 2435) },
    { id: '206', name: 'מעבדת פיזיקה',          type: 'physics',    area: 64.83,  wing: 'n', poly: rect(2765, 480, 2995, 800) },
    { id: '209', name: 'כיתת מחשבים',           type: 'computers',  area: 64.83,  wing: 'n', poly: rect(2995, 480, 3225, 800) },
    { id: '207', name: 'כיתת מחשבים',           type: 'computers',  area: 64.83,  wing: 'n', poly: rect(3225, 480, 3450, 800) },
    { id: '201', name: 'מעבדת המרת אנרגיה',     type: 'energy',     area: 85.6,   wing: 's', poly: [[775, 930], [1040, 930], [1040, 1245], [745, 1245]] },
    { id: '202', name: 'מעבדת חשמל ובקרה',      type: 'control',    area: 64.83,  wing: 's', poly: rect(1040, 930, 1275, 1245) },
    { id: '203', name: 'מעבדת אלקטרוניקה',      type: 'electronics',area: 64.38,  wing: 's', poly: rect(1275, 930, 1495, 1245) },
    { id: '204', name: 'מעבדת אלקטרוניקה',      type: 'electronics',area: 64.38,  wing: 's', poly: rect(1495, 930, 1715, 1245) },
    { id: '311', name: 'מרחב למידה מתקדמת',     type: 'learning',   area: null,   wing: 's', poly: rect(1940, 930, 2230, 1245) },
    { id: '310', name: 'מרחב למידה מתקדמת',     type: 'learning',   area: null,   wing: 's', poly: rect(2230, 930, 2420, 1245) },
    { id: '312', name: 'מרחב למידה מתקדמת',     type: 'learning',   area: null,   wing: 's', poly: rect(2420, 930, 2630, 1245) },
    { id: '205', name: 'מעבדת אלקטרוניקה',      type: 'electronics',area: 64.38,  wing: 's', poly: rect(2765, 930, 2995, 1245) },
    { id: '208', name: 'כיתת מחשבים',           type: 'computers',  area: 64.83,  wing: 's', poly: rect(2995, 930, 3225, 1245) },
    { id: '210', name: 'כיתת מחשבים',           type: 'computers',  area: 64.83,  wing: 's', poly: rect(3225, 930, 3450, 1245) }
  ];

  // Protected spaces and service rooms are deliberately left out of the model.
  const SERVICE = [];

  const FLOORS = [
    { kind: 'corridor', poly: [[790, 800], [3530, 800], [3530, 930], [780, 930]] },
    { kind: 'corridor', poly: rect(3450, 480, 3530, 1245) },
    { kind: 'entry', name: 'כניסה', poly: rect(2630, 450, 2765, 800) },
    { kind: 'entry', name: 'כניסה', poly: rect(1830, 930, 1940, 1245) },
    { kind: 'entry', name: 'כניסה', poly: rect(2630, 930, 2765, 1245) }
  ];

  // tiered seating (sheet 405) in the five tall labs: 4 steps of 0.45 m, rising toward the corridor
  const TRIBUNE = { y0: 675, y1: 790, steps: 4, rise: 0.45, inset: [75, 30] };

  const toM = ([x, y]) => [(x - OX) * PX - W / 2, (y - OY) * PX - D / 2];

  window.BUILDING = {
    PX, W, D, LABS, SERVICE, FLOORS, TRIBUNE, TYPES, toM,
    H: { normal: 4.05, tall: 8.1 },
    source: 'סרטוט 100_B תכנית קומת כניסה, 200_B חתכים, 405 יציעים'
  };
})();
