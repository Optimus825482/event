import type { SaleCategory } from "@/domain/seating";
import type { DecorInput, TableInput } from "@/features/venue/schemas";

export const DIAMOND_TABLES = [
  [1, -0.93885, -0.997354],
  [2, -0.814688, -0.997354],
  [3, -0.690525, -0.997354],
  [4, -0.566363, -0.997354],
  [5, -0.4422, -0.997354],
  [6, 0.4422, -0.997354],
  [7, 0.566363, -0.997354],
  [8, 0.690525, -0.997354],
  [9, 0.814688, -0.997354],
  [10, 0.93885, -0.997354],
  [11, -0.89955, -0.840212],
  [12, -0.7734, -0.840212],
  [13, -0.64725, -0.840212],
  [14, -0.5211, -0.840212],
  [15, -0.39495, -0.840212],
  [16, 0.39495, -0.840212],
  [17, 0.5211, -0.840212],
  [18, 0.64725, -0.840212],
  [19, 0.7734, -0.840212],
  [20, 0.89955, -0.840212],
  [21, -0.9079, -0.683069],
  [22, -0.785575, -0.683069],
  [23, -0.66325, -0.683069],
  [24, -0.540925, -0.683069],
  [25, -0.4186, -0.683069],
  [26, 0.4186, -0.683069],
  [27, 0.540925, -0.683069],
  [28, 0.66325, -0.683069],
  [29, 0.785575, -0.683069],
  [30, 0.9079, -0.683069],
  [31, -0.88215, -0.52381],
  [32, -0.755983, -0.52381],
  [33, -0.629817, -0.52381],
  [34, -0.50365, -0.52381],
  [35, -0.377483, -0.52381],
  [36, -0.251317, -0.52381],
  [37, -0.12515, -0.52381],
  [38, 0.12515, -0.52381],
  [39, 0.251317, -0.52381],
  [40, 0.377483, -0.52381],
  [41, 0.50365, -0.52381],
  [42, 0.629817, -0.52381],
  [43, 0.755983, -0.52381],
  [44, 0.88215, -0.52381],
  [45, -0.88595, -0.362434],
  [46, -0.760783, -0.362434],
  [47, -0.635617, -0.362434],
  [48, -0.51045, -0.362434],
  [49, -0.385283, -0.362434],
  [50, -0.260117, -0.362434],
  [51, -0.13495, -0.362434],
  [52, 0.13495, -0.362434],
  [53, 0.260117, -0.362434],
  [54, 0.385283, -0.362434],
  [55, 0.51045, -0.362434],
  [56, 0.635617, -0.362434],
  [57, 0.760783, -0.362434],
  [58, 0.88595, -0.362434],
  [59, -0.843, -0.193122],
  [60, -0.72468, -0.193122],
  [61, -0.60636, -0.193122],
  [62, -0.48804, -0.193122],
  [63, -0.36972, -0.193122],
  [64, -0.2514, -0.193122],
  [65, 0.2514, -0.193122],
  [66, 0.36972, -0.193122],
  [67, 0.48804, -0.193122],
  [68, 0.60636, -0.193122],
  [69, 0.72468, -0.193122],
  [70, 0.843, -0.193122],
  [71, -0.8646, -0.018519],
  [72, -0.739543, -0.018519],
  [73, -0.614486, -0.018519],
  [74, -0.489429, -0.018519],
  [75, -0.364371, -0.018519],
  [76, -0.239314, -0.018519],
  [77, -0.114257, -0.018519],
  [78, 0.0108, -0.018519],
  [79, 0.135857, -0.018519],
  [80, 0.260914, -0.018519],
  [81, 0.385971, -0.018519],
  [82, 0.511029, -0.018519],
  [83, 0.636086, -0.018519],
  [84, 0.761143, -0.018519],
  [85, 0.8862, -0.018519],
  [86, -0.8646, 0.140212],
  [87, -0.739543, 0.140212],
  [88, -0.614486, 0.140212],
  [89, -0.489429, 0.140212],
  [90, -0.364371, 0.140212],
  [91, -0.239314, 0.140212],
  [92, -0.114257, 0.140212],
  [93, 0.0108, 0.140212],
  [94, 0.135857, 0.140212],
  [95, 0.260914, 0.140212],
  [96, 0.385971, 0.140212],
  [97, 0.511029, 0.140212],
  [98, 0.636086, 0.140212],
  [99, 0.761143, 0.140212],
  [100, 0.8862, 0.140212],
  [101, -0.824, 0.321693],
  [102, -0.699693, 0.321693],
  [103, -0.575386, 0.321693],
  [104, -0.451079, 0.321693],
  [105, -0.326771, 0.321693],
  [106, -0.202464, 0.321693],
  [107, -0.078157, 0.321693],
  [108, 0.04615, 0.321693],
  [109, 0.170457, 0.321693],
  [110, 0.294764, 0.321693],
  [111, 0.419071, 0.321693],
  [112, 0.543379, 0.321693],
  [113, 0.667686, 0.321693],
  [114, 0.791993, 0.321693],
  [115, 0.9163, 0.321693],
  [116, -0.8442, 0.502646],
  [117, -0.722013, 0.502646],
  [118, -0.599827, 0.502646],
  [119, -0.47764, 0.502646],
  [120, -0.355453, 0.502646],
  [121, -0.233267, 0.502646],
  [122, -0.11108, 0.502646],
  [123, 0.011107, 0.502646],
  [124, 0.133293, 0.502646],
  [125, 0.25548, 0.502646],
  [126, 0.377667, 0.502646],
  [127, 0.499853, 0.502646],
  [128, 0.62204, 0.502646],
  [129, 0.744227, 0.502646],
  [130, 0.866413, 0.502646],
  [131, 0.9886, 0.502646],
  [132, -0.9125, 0.683598],
  [133, -0.7937, 0.683598],
  [134, -0.6749, 0.683598],
  [135, -0.5561, 0.683598],
  [136, -0.4373, 0.683598],
  [137, -0.3185, 0.683598],
  [138, -0.1997, 0.683598],
  [139, 0.3086, 0.683598],
  [140, 0.43732, 0.683598],
  [141, 0.56604, 0.683598],
  [142, 0.69476, 0.683598],
  [143, 0.82348, 0.683598],
  [144, 0.9522, 0.683598],
  [145, -1.0, -0.054497],
  [146, -1.0, 0.093122],
  [147, -1.0, 0.240741],
  [148, 1.010453, -0.593],
  [149, 1.010453, -0.4328],
  [150, 1.010453, -0.2233],
  [151, 1.010453, 0.0538],
  [152, 1.010453, -0.7371],
  [153, 0.715, 0.860317],
  [154, 0.535, 0.860317],
  [155, -0.395, 0.860317],
  [156, -0.575, 0.860317],
  [157, -1.0, 0.43],
  [158, -1.0, -0.3317],
  [159, -1.0, -0.5135],
  [160, -0.72, 0.860317],
  [161, -0.885, 0.860317],
] as const;

export const DIAMOND_STAGE_TABLES = [
  4, 5, 6, 7, 14, 15, 16, 17, 24, 25, 26, 27, 34, 35, 36, 37, 38, 39, 40, 41, 49, 50, 51, 52, 53, 54, 63, 64, 65, 66,
  75, 76, 77, 78, 79, 80, 81, 91, 92, 93, 94, 95,
] as const;

export const DIAMOND_BOXES = ["9B", "9A", "8B", "8", "7", "6", "5", "4", "3B", "3A", "2", "1"] as const;

/** K1: 15 px = 1 m. */
const PX_PER_METER = 15;
export const DIAMOND_CANVAS = { width: 960, height: 710 } as const;
export const DIAMOND_TABLE_CAPACITY = 12;

export type DiamondUnit = {
  label: string;
  x: number;
  y: number;
  capacity: number;
  isLoca: boolean;
  category: SaleCategory;
  sortNumber: number;
  size: number;
  floor: number;
};

const toCanvasX = (xm: number) => 480 + xm * PX_PER_METER;
const toCanvasY = (zm: number) => (zm + 22) * PX_PER_METER;

const STAGE_TABLE_SET = new Set<number>(DIAMOND_STAGE_TABLES);

/** 161 masa + 12 loca için Diamond salon birimlerini döner. */
export function diamondUnits(): DiamondUnit[] {
  const tables: DiamondUnit[] = DIAMOND_TABLES.map(([num, nx, nz]) => {
    const xm = nx * 28.7;
    const zm = nz * 18.9;
    const category: SaleCategory = STAGE_TABLE_SET.has(num) ? "vip" : nz < 0.28 ? "premium" : "standard";
    return {
      label: `M-${num}`,
      x: toCanvasX(xm),
      y: toCanvasY(zm),
      capacity: DIAMOND_TABLE_CAPACITY,
      isLoca: false,
      category,
      sortNumber: num,
      size: 40,
      floor: 1,
    };
  });

  const locas: DiamondUnit[] = DIAMOND_BOXES.map((box, index) => {
    const xm = (index - 5.5) * 4.97;
    const zm = 21.18;
    return {
      label: `L-${box}`,
      x: toCanvasX(xm),
      y: toCanvasY(zm),
      capacity: DIAMOND_TABLE_CAPACITY,
      isLoca: true,
      category: "vip",
      sortNumber: 1000 + index,
      size: 56,
      floor: 2,
    };
  });

  return [...tables, ...locas];
}

/** `writeLayout` girdisi olarak Diamond salon yerleşimini ve dekorunu üretir. */
export function diamondLayout(): { tables: TableInput[]; decor: DecorInput } {
  const tables: TableInput[] = diamondUnits().map((u) => ({
    label: u.label,
    capacity: u.capacity,
    tableTypeId: null,
    x: u.x,
    y: u.y,
    isLoca: u.isLoca,
    isVip: u.category === "vip",
    size: u.size,
    floor: u.floor,
    sortNumber: u.sortNumber,
  }));

  const border = { color: "#e2e8f0", width: 4 } as const;
  // 3B duvar sınırları (x = ±32m → 0/960 px, z = -22m → 0 px, balkon önü z = +18.9m → 614 px).
  const bounds = { left: 6, top: 6, right: 954, bottom: 614 };

  const decor: DecorInput = {
    width: DIAMOND_CANVAS.width,
    height: DIAMOND_CANVAS.height,
    elements: [
      {
        id: "stage",
        kind: "stage",
        x: toCanvasX(-17.4 / 2),
        y: toCanvasY(-15.9 - 8.5 / 2),
        width: Math.round(17.4 * PX_PER_METER),
        height: Math.round(8.5 * PX_PER_METER),
        label: "SAHNE",
        color: "#eab308",
      },
      {
        id: "catwalk-stem",
        kind: "catwalk",
        x: toCanvasX(-2.7 / 2),
        y: toCanvasY(-7.9 - 8 / 2),
        width: 2.7 * PX_PER_METER,
        height: 8 * PX_PER_METER,
        label: "",
        color: "#65a30d",
      },
      {
        id: "catwalk-cross",
        kind: "catwalk",
        x: toCanvasX(-10.6 / 2),
        y: toCanvasY(-3.15 - 2.7 / 2),
        width: 10.6 * PX_PER_METER,
        height: 2.7 * PX_PER_METER,
        label: "",
        color: "#65a30d",
      },
      {
        id: "foh",
        kind: "area",
        x: Math.round(toCanvasX(1.4 - 10 / 2)),
        y: Math.round(toCanvasY(15.85 - 4.65 / 2)),
        width: Math.round(10 * PX_PER_METER),
        height: Math.round(4.65 * PX_PER_METER),
        label: "SYSTEM KONTROL",
        color: "#475569",
      },
    ],
    lines: [
      { id: "border-top", x1: bounds.left, y1: bounds.top, x2: bounds.right, y2: bounds.top, ...border },
      { id: "border-left", x1: bounds.left, y1: bounds.top, x2: bounds.left, y2: bounds.bottom, ...border },
      { id: "border-right", x1: bounds.right, y1: bounds.top, x2: bounds.right, y2: bounds.bottom, ...border },
      { id: "border-bottom", x1: bounds.left, y1: bounds.bottom, x2: bounds.right, y2: bounds.bottom, ...border },
    ],
  };

  return { tables, decor };
}
