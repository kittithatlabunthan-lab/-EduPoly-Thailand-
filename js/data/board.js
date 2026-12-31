// Board configuration, avatars, and action cards for เกมเศรษฐีอัจฉริยะ (EduPoly Thailand)

export const SUBJECTS = {
  math: {
    id: 'math',
    name: 'คณิตศาสตร์',
    short: 'คณิต',
    icon: '🔢',
    color: '#2563eb',
    bg: '#dbeafe',
    border: '#60a5fa'
  },
  science: {
    id: 'science',
    name: 'วิทยาศาสตร์',
    short: 'วิทย์',
    icon: '🔬',
    color: '#059669',
    bg: '#d1fae5',
    border: '#34d399'
  },
  thai: {
    id: 'thai',
    name: 'ภาษาไทย',
    short: 'ไทย',
    icon: '📖',
    color: '#d97706',
    bg: '#fef3c7',
    border: '#fbbf24'
  },
  english: {
    id: 'english',
    name: 'ภาษาอังกฤษ',
    short: 'อังกฤษ',
    icon: '🔤',
    color: '#7c3aed',
    bg: '#ede9fe',
    border: '#a78bfa'
  },
  social: {
    id: 'social',
    name: 'สังคมศึกษา',
    short: 'สังคม',
    icon: '🌍',
    color: '#e11d48',
    bg: '#ffe4e6',
    border: '#fb7185'
  }
};

export const SUBJECT_IDS = Object.keys(SUBJECTS);

export const AVATARS = [
  { id: 'lion', emoji: '🦁', name: 'สิงโต' },
  { id: 'rabbit', emoji: '🐰', name: 'กระต่าย' },
  { id: 'panda', emoji: '🐼', name: 'แพนด้า' },
  { id: 'fox', emoji: '🦊', name: 'จิ้งจอก' },
  { id: 'frog', emoji: '🐸', name: 'กบ' },
  { id: 'unicorn', emoji: '🦄', name: 'ยูนิคอร์น' },
  { id: 'rocket', emoji: '🚀', name: 'จรวด' },
  { id: 'robot', emoji: '🤖', name: 'หุ่นยนต์' }
];

export const PLAYER_COLORS = [
  '#ef4444', // red
  '#3b82f6', // blue
  '#10b981', // emerald
  '#f59e0b', // amber
  '#8b5cf6', // violet
  '#ec4899'  // pink
];

// 24 tiles laid out clockwise around a 7x7 CSS grid perimeter
// Bottom row (right -> left): 0 (col 7, row 7) .. 6 (col 1, row 7)
// Left col (bottom -> top): 7 (col 1, row 6) .. 12 (col 1, row 1)
// Top row (left -> right): 13 (col 2, row 1) .. 18 (col 7, row 1)
// Right col (top -> bottom): 19 (col 7, row 2) .. 23 (col 7, row 6)
export const BOARD_TILES = [
  {
    id: 0,
    type: 'start',
    name: 'จุดเริ่มต้น',
    shortName: 'START',
    icon: '🏁',
    desc: 'เดินผ่านหรือตกช่องนี้ รับโบนัส 200 เหรียญ!',
    color: '#10b981',
    gridCol: 7,
    gridRow: 7
  },
  {
    id: 1,
    type: 'property',
    group: 'math',
    name: 'เมืองตัวเลข',
    shortName: 'ตัวเลข',
    icon: '🧮',
    price: 120,
    rent: [30, 70, 140, 220],
    upgradeCost: 80,
    color: '#2563eb',
    gridCol: 6,
    gridRow: 7
  },
  {
    id: 2,
    type: 'treasure',
    name: 'หีบความรู้',
    shortName: 'หีบความรู้',
    icon: '🎁',
    desc: 'ตอบคำถามคละวิชา เปิดหีบสมบัติรับรางวัล!',
    color: '#0ea5e9',
    gridCol: 5,
    gridRow: 7
  },
  {
    id: 3,
    type: 'property',
    group: 'math',
    name: 'หอคอยสูตรคูณ',
    shortName: 'สูตรคูณ',
    icon: '📐',
    price: 140,
    rent: [35, 85, 160, 250],
    upgradeCost: 90,
    color: '#2563eb',
    gridCol: 4,
    gridRow: 7
  },
  {
    id: 4,
    type: 'property',
    group: 'math',
    name: 'ปราสาทเรขาคณิต',
    shortName: 'เรขาคณิต',
    icon: '🔷',
    price: 160,
    rent: [40, 95, 180, 280],
    upgradeCost: 100,
    color: '#2563eb',
    gridCol: 3,
    gridRow: 7
  },
  {
    id: 5,
    type: 'station',
    group: 'station',
    name: 'รถโรงเรียนด่วน',
    shortName: 'รถโรงเรียน',
    icon: '🚌',
    price: 200,
    rent: [60, 140],
    upgradeCost: 0,
    color: '#0891b2',
    gridCol: 2,
    gridRow: 7
  },
  {
    id: 6,
    type: 'jail',
    name: 'ห้องสมุดทบทวน',
    shortName: 'ห้องสมุด',
    icon: '📚',
    desc: 'ถ้ามาเยี่ยมชมปลอดภัย! ถ้าถูกส่งมาทบทวน ให้ตอบคำถามถูกหรือจ่าย 100 เหรียญเพื่อออก',
    color: '#64748b',
    gridCol: 1,
    gridRow: 7
  },
  {
    id: 7,
    type: 'property',
    group: 'science',
    name: 'สวนพฤกษศาสตร์',
    shortName: 'พฤกษศาสตร์',
    icon: '🌱',
    price: 180,
    rent: [45, 105, 195, 300],
    upgradeCost: 110,
    color: '#059669',
    gridCol: 1,
    gridRow: 6
  },
  {
    id: 8,
    type: 'chance',
    name: 'การ์ดดวงอัจฉริยะ',
    shortName: 'การ์ดดวง',
    icon: '⚡',
    desc: 'สุ่มการ์ดเหตุการณ์พิเศษพร้อมคำถามท้าทาย!',
    color: '#f59e0b',
    gridCol: 1,
    gridRow: 5
  },
  {
    id: 9,
    type: 'property',
    group: 'science',
    name: 'ห้องแล็บมหัศจรรย์',
    shortName: 'ห้องแล็บ',
    icon: '🧪',
    price: 200,
    rent: [50, 120, 220, 330],
    upgradeCost: 120,
    color: '#059669',
    gridCol: 1,
    gridRow: 4
  },
  {
    id: 10,
    type: 'property',
    group: 'science',
    name: 'หอดูดาวจักรวาล',
    shortName: 'หอดูดาว',
    icon: '🪐',
    price: 220,
    rent: [55, 130, 240, 360],
    upgradeCost: 130,
    color: '#059669',
    gridCol: 1,
    gridRow: 3
  },
  {
    id: 11,
    type: 'tax',
    name: 'กองทุนห้องเรียน',
    shortName: 'กองทุน',
    icon: '🏫',
    amount: 100,
    desc: 'บริจาคเข้ากองกลาง 100 เหรียญ (ตอบคำถามถูกลดเหลือ 50 เหรียญ!)',
    color: '#6366f1',
    gridCol: 1,
    gridRow: 2
  },
  {
    id: 12,
    type: 'freeparking',
    name: 'สวนสนุกความรู้',
    shortName: 'สวนสนุก',
    icon: '🎪',
    desc: 'พักผ่อนรับเหรียญกองกลางทั้งหมด (อย่างน้อย 100 เหรียญ)!',
    color: '#ec4899',
    gridCol: 1,
    gridRow: 1
  },
  {
    id: 13,
    type: 'property',
    group: 'thai',
    name: 'ตลาดคำคล้องจอง',
    shortName: 'คล้องจอง',
    icon: '🏮',
    price: 220,
    rent: [55, 130, 245, 370],
    upgradeCost: 130,
    color: '#d97706',
    gridCol: 2,
    gridRow: 1
  },
  {
    id: 14,
    type: 'property',
    group: 'thai',
    name: 'หมู่บ้านสุภาษิต',
    shortName: 'สุภาษิต',
    icon: '📜',
    price: 240,
    rent: [60, 145, 265, 400],
    upgradeCost: 140,
    color: '#d97706',
    gridCol: 3,
    gridRow: 1
  },
  {
    id: 15,
    type: 'treasure',
    name: 'หีบความรู้',
    shortName: 'หีบความรู้',
    icon: '🎁',
    desc: 'ตอบคำถามคละวิชา เปิดหีบสมบัติรับรางวัล!',
    color: '#0ea5e9',
    gridCol: 4,
    gridRow: 1
  },
  {
    id: 16,
    type: 'property',
    group: 'english',
    name: 'ABC Cafe',
    shortName: 'ABC Cafe',
    icon: '☕',
    price: 260,
    rent: [65, 155, 285, 430],
    upgradeCost: 150,
    color: '#7c3aed',
    gridCol: 5,
    gridRow: 1
  },
  {
    id: 17,
    type: 'property',
    group: 'english',
    name: 'Alphabet Castle',
    shortName: 'Alphabet',
    icon: '🏰',
    price: 280,
    rent: [70, 170, 310, 460],
    upgradeCost: 160,
    color: '#7c3aed',
    gridCol: 6,
    gridRow: 1
  },
  {
    id: 18,
    type: 'gotojail',
    name: 'เข้าห้องติวเข้ม',
    shortName: 'ห้องติวเข้ม',
    icon: '📝',
    desc: 'ย้ายไปห้องสมุดทบทวนเพื่อฝึกฝนความรู้!',
    color: '#ef4444',
    gridCol: 7,
    gridRow: 1
  },
  {
    id: 19,
    type: 'property',
    group: 'social',
    name: 'เมืองอาเซียน',
    shortName: 'อาเซียน',
    icon: '🌏',
    price: 300,
    rent: [75, 180, 330, 500],
    upgradeCost: 170,
    color: '#e11d48',
    gridCol: 7,
    gridRow: 2
  },
  {
    id: 20,
    type: 'chance',
    name: 'การ์ดดวงอัจฉริยะ',
    shortName: 'การ์ดดวง',
    icon: '⚡',
    desc: 'สุ่มการ์ดเหตุการณ์พิเศษพร้อมคำถามท้าทาย!',
    color: '#f59e0b',
    gridCol: 7,
    gridRow: 3
  },
  {
    id: 21,
    type: 'station',
    group: 'station',
    name: 'ห้องคอมพิวเตอร์',
    shortName: 'คอมพิวเตอร์',
    icon: '💻',
    price: 200,
    rent: [60, 140],
    upgradeCost: 0,
    color: '#0891b2',
    gridCol: 7,
    gridRow: 4
  },
  {
    id: 22,
    type: 'property',
    group: 'social',
    name: 'พิพิธภัณฑ์ประวัติศาสตร์',
    shortName: 'พิพิธภัณฑ์',
    icon: '🏛️',
    price: 320,
    rent: [85, 200, 360, 540],
    upgradeCost: 180,
    color: '#e11d48',
    gridCol: 7,
    gridRow: 5
  },
  {
    id: 23,
    type: 'property',
    group: 'social',
    name: 'อุทยานสิ่งแวดล้อม',
    shortName: 'สิ่งแวดล้อม',
    icon: '🌿',
    price: 360,
    rent: [95, 225, 410, 620],
    upgradeCost: 200,
    color: '#e11d48',
    gridCol: 7,
    gridRow: 6
  }
];

export const CHANCE_CARDS = [
  {
    id: 'c1',
    title: '🏆 ชนะประกวดตอบปัญหา!',
    desc: 'คุณครูมอบทุนการศึกษาให้ 150 เหรียญ!',
    type: 'money',
    amount: 150
  },
  {
    id: 'c2',
    title: '🚀 ยานความรู้พาวาร์ป!',
    desc: 'เดินหน้าไปยัง "จุดเริ่มต้น" และรับโบนัส 200 เหรียญ!',
    type: 'move_start'
  },
  {
    id: 'c3',
    title: '🎉 วันเกิดเพื่อนร่วมห้อง',
    desc: 'เพื่อนๆ ทุกคนร่วมอวยพร มอบเหรียญให้คุณคนละ 40 เหรียญ!',
    type: 'collect_all',
    amount: 40
  },
  {
    id: 'c4',
    title: '🚌 ขึ้นรถโรงเรียนฟรี!',
    desc: 'เดินหน้า 3 ช่องทันที!',
    type: 'move_steps',
    steps: 3
  },
  {
    id: 'c5',
    title: '📚 ลืมส่งการบ้าน!',
    desc: 'จ่ายค่าปรับเข้ากองกลาง 80 เหรียญ',
    type: 'pay_pot',
    amount: 80
  },
  {
    id: 'c6',
    title: '⭐ ดาวรุ่งประจำสัปดาห์',
    desc: 'รับโบนัส 120 เหรียญจากความตั้งใจเรียน!',
    type: 'money',
    amount: 120
  },
  {
    id: 'c7',
    title: '🎪 บัตรเชิญสวนสนุกความรู้',
    desc: 'ย้ายไปยัง "สวนสนุกความรู้" และรับเหรียญกองกลาง!',
    type: 'move_to',
    target: 12
  },
  {
    id: 'c8',
    title: '🔧 ซ่อมแซมอุปกรณ์การเรียน',
    desc: 'จ่ายค่าบำรุงรักษา 60 เหรียญเข้ากองกลาง',
    type: 'pay_pot',
    amount: 60
  }
];

export const REACTION_EMOJIS = ['👏', '🎉', '🔥', '😮', '😄', '💡'];
