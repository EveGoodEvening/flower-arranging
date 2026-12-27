export type FlowerKind =
  | "rose"
  | "tulip"
  | "cosmos"
  | "hydrangea"
  | "chamomile"
  | "anemone"
  | "gypsophila"
  | "eucalyptus";
export type VaseKind = "ceramic" | "glass" | "terracotta" | "ribbed";
export type FlowerCategory = "main" | "filler" | "greenery";

export interface FlowerDefinition {
  id: FlowerKind;
  name: string;
  latin: string;
  category: FlowerCategory;
  color: string;
  colors: string[];
  description: string;
}
export interface Stem {
  id: string;
  kind: FlowerKind;
  color: string;
  x: number;
  z: number;
  height: number;
  tilt: number;
  rotation: number;
  seed: number;
}
export interface Arrangement {
  name: string;
  vase: VaseKind;
  vaseColor: string;
  background: "linen" | "sage" | "rose";
  stems: Stem[];
}

// The order corresponds to the profiles in blooms.ts, rose.ts and foliage.ts.
export const FORMS: Record<FlowerKind, readonly string[]> = {
  rose: ["露蕊", "含苞", "重瓣", "卷心"],
  tulip: ["杯形", "盛开", "含苞", "尖瓣"],
  cosmos: ["平展", "宽瓣", "重瓣", "半开", "红晕"],
  hydrangea: ["圆簇", "密簇", "扁圆", "花边"],
  chamomile: ["疏枝", "多枝", "新蕾", "散花"],
  anemone: ["重瓣", "六瓣", "半开", "舒展"],
  gypsophila: ["新蕾", "轻盈", "疏枝", "繁花"],
  eucalyptus: ["长叶", "分枝", "密叶", "圆叶"],
};

export const FLOWERS: FlowerDefinition[] = [
  {
    id: "rose",
    name: "花园玫瑰",
    latin: "Garden rose",
    category: "main",
    color: "#ed9a8b",
    colors: ["#ed9a8b", "#f6d5aa", "#d36c80", "#aa3b54", "#ffeddd"],
    description: "层层舒展的花瓣，藏着温柔的心事。",
  },
  {
    id: "tulip",
    name: "郁金香",
    latin: "Tulip",
    category: "main",
    color: "#e79087",
    colors: ["#e79087", "#f8eddb", "#ae5377", "#ffae43", "#f7b799"],
    description: "向光生长，为花束留一笔轻盈。",
  },
  {
    id: "cosmos",
    name: "波斯菊",
    latin: "Cosmos",
    category: "filler",
    color: "#db788d",
    colors: ["#db788d", "#f6e8ed", "#b53a59", "#ee995d"],
    description: "细细的枝，托起一小片自在的风。",
  },
  {
    id: "hydrangea",
    name: "绣球花",
    latin: "Hydrangea",
    category: "main",
    color: "#729cc5",
    colors: ["#729cc5", "#afbea5", "#b598bd", "#dbe0c3"],
    description: "一簇细碎的花，把浪漫聚在一起。",
  },
  {
    id: "anemone",
    name: "银莲花",
    latin: "Anemone",
    category: "main",
    color: "#faf0e4",
    colors: ["#faf0e4", "#d87189", "#8d7ac1", "#bd3d54"],
    description: "墨蓝色的花心，衬得花瓣像薄绢。",
  },
  {
    id: "chamomile",
    name: "小雏菊",
    latin: "Chamomile",
    category: "filler",
    color: "#f4edda",
    colors: ["#f4edda", "#ffe294", "#edbcad"],
    description: "像散落的日光，让每一处空隙发亮。",
  },
  {
    id: "gypsophila",
    name: "满天星",
    latin: "Baby’s breath",
    category: "filler",
    color: "#fffaf1",
    colors: ["#fffaf1", "#e9c2c7", "#d8d2eb"],
    description: "在花与花之间，点几簇细白的星。",
  },
  {
    id: "eucalyptus",
    name: "尤加利",
    latin: "Eucalyptus",
    category: "greenery",
    color: "#789786",
    colors: ["#789786", "#4b6c5a", "#9aa879", "#6f8e93"],
    description: "灰绿的圆叶，为花与花留一点呼吸。",
  },
];
export const VASES: {
  id: VaseKind;
  name: string;
  english: string;
  color: string;
  description: string;
}[] = [
  {
    id: "ceramic",
    name: "素白陶瓶",
    english: "Soft ceramic",
    color: "#e8dfcf",
    description: "手作肌理 · 温润哑光",
  },
  {
    id: "glass",
    name: "烟色玻璃",
    english: "Smoked glass",
    color: "#b4b9a2",
    description: "半透烟绿 · 轻盈通透",
  },
  {
    id: "terracotta",
    name: "赤陶花器",
    english: "Terracotta",
    color: "#b96f50",
    description: "天然陶土 · 质朴暖意",
  },
  {
    id: "ribbed",
    name: "褶影瓷瓶",
    english: "Pleated porcelain",
    color: "#c6d6c6",
    description: "竖向细褶 · 细腻青瓷",
  },
];

function stem(
  kind: FlowerKind,
  x: number,
  z: number,
  height: number,
  tilt: number,
  rotation: number,
  seed: number,
  color?: string,
): Stem {
  return {
    id: `stem-${seed}`,
    kind,
    color: color ?? FLOWERS.find((f) => f.id === kind)!.color,
    x,
    z,
    height,
    tilt,
    rotation,
    seed,
  };
}
export const PRESETS: {
  id: string;
  name: string;
  english: string;
  mood: string;
  arrangement: Arrangement;
}[] = [
  {
    id: "spring",
    name: "春日来信",
    english: "A letter from spring",
    mood: "自然 · 轻盈",
    arrangement: {
      name: "一隅春光",
      vase: "ceramic",
      vaseColor: "#e8dfcf",
      background: "linen",
      stems: [
        stem("eucalyptus", -0.14, -0.06, 1.27, 38, 202, 11, "#648071"),
        stem("eucalyptus", 0.14, -0.07, 1.12, 42, 332, 12, "#617c72"),
        stem("eucalyptus", -0.01, -0.11, 1.27, 16, 275, 13, "#718f79"),
        stem("eucalyptus", 0.12, 0.02, 0.84, 38, 14, 14, "#5d7c6e"),
        stem("eucalyptus", -0.12, 0.04, 0.83, 37, 173, 15, "#879d91"),
        stem("tulip", -0.08, -0.01, 1.29, 18, 202, 22, "#f7b799"),
        stem("tulip", 0.1, -0.03, 1.08, 21, 353, 21),
        stem("rose", -0.04, 0.06, 1.09, 22, 116, 31),
        stem("rose", 0.02, 0.02, 0.96, 16, 62, 32, "#f6d5aa"),
        stem("rose", 0.06, 0.12, 0.78, 36, 52, 33, "#d36c80"),
        stem("hydrangea", -0.02, 0.12, 0.65, 26, 103, 73, "#afbea5"),
        stem("hydrangea", 0.01, -0.07, 0.98, 11, 280, 74, "#b598bd"),
        stem("cosmos", -0.12, 0.04, 1.06, 30, 162, 41),
        stem("cosmos", 0.1, 0.02, 1, 37, 14, 45, "#f6e8ed"),
        stem("cosmos", -0.135, 0.09, 0.8, 35, 139, 43, "#ffded7"),
        stem("chamomile", 0, 0.04, 1.32, 7, 110, 51),
        stem("chamomile", 0.08, 0.08, 1.09, 33, 37, 52),
        stem("gypsophila", -0.08, -0.1, 1.13, 29, 214, 53),
        stem("gypsophila", 0.03, 0.17, 0.8, 42, 76, 58),
        stem("gypsophila", 0.1, -0.11, 1.18, 27, 319, 56),
      ],
    },
  },
  {
    id: "sunset",
    name: "落日花园",
    english: "The golden hour",
    mood: "温暖 · 丰盈",
    arrangement: {
      name: "把落日留下",
      vase: "terracotta",
      vaseColor: "#b96f50",
      background: "rose",
      stems: [
        stem("eucalyptus", -0.13, -0.04, 1.18, 40, 194, 61, "#596f50"),
        stem("eucalyptus", 0.09, -0.08, 1.2, 34, 325, 62, "#718676"),
        stem("eucalyptus", 0.09, -0.01, 0.73, 39, 6, 60, "#566c54"),
        stem("eucalyptus", -0.09, 0.03, 0.96, 38, 173, 93, "#47644e"),
        stem("tulip", 0.03, -0.04, 1.24, 12, 327, 66, "#ffae43"),
        stem("tulip", -0.09, -0.02, 1.06, 27, 181, 67, "#e46f58"),
        stem("tulip", 0.1, -0.03, 1.04, 36, 359, 85, "#f78a49"),
        stem("rose", -0.02, 0.09, 0.97, 19, 115, 54, "#aa3b54"),
        stem("rose", 0.07, 0.06, 0.99, 23, 53, 63, "#e68369"),
        stem("rose", 0.02, 0.12, 0.73, 32, 79, 40, "#f8c685"),
        stem("rose", -0.08, 0.05, 0.71, 30, 143, 57, "#cb6245"),
        stem("rose", -0.01, -0.02, 1.07, 12, 225, 65, "#d86054"),
        stem("anemone", -0.09, 0.08, 0.95, 39, 156, 79, "#ee8747"),
        stem("cosmos", 0.09, 0.03, 1.17, 24, 12, 68, "#b53a59"),
        stem("cosmos", 0.07, 0.09, 0.86, 39, 34, 87, "#ca4d57"),
        stem("chamomile", -0.01, 0.09, 1.21, 12, 82, 69, "#ffe294"),
        stem("chamomile", -0.07, -0.04, 1.06, 29, 210, 51, "#ffc061"),
        stem("gypsophila", -0.04, 0.13, 0.77, 38, 106, 80, "#ffda9a"),
      ],
    },
  },
  {
    id: "moon",
    name: "月光白",
    english: "A quiet kind of beauty",
    mood: "清雅 · 留白",
    arrangement: {
      name: "月光落在花上",
      vase: "ribbed",
      vaseColor: "#c6d6c6",
      background: "sage",
      stems: [
        stem("eucalyptus", -0.12, -0.04, 1.2, 26, 190, 71, "#628471"),
        stem("eucalyptus", 0.15, -0.05, 1.11, 41, 338, 72, "#71968d"),
        stem("eucalyptus", -0.1, 0, 0.92, 36, 171, 103, "#728c7f"),
        stem("eucalyptus", 0.05, -0.08, 1.34, 20, 326, 113, "#88a4a1"),
        stem("hydrangea", -0.05, 0.04, 0.81, 17, 150, 73),
        stem("hydrangea", 0.05, 0.01, 0.72, 22, 31, 74, "#cdd7c1"),
        stem("rose", 0.03, 0, 0.98, 9, 24, 95, "#ffeddd"),
        stem("anemone", 0, 0.1, 0.84, 27, 91, 75),
        stem("anemone", -0.06, 0.05, 1.11, 27, 146, 42),
        stem("tulip", -0.01, -0.04, 1.19, 13, 248, 26, "#f8eddb"),
        stem("tulip", 0.12, 0, 1.05, 28, 8, 28, "#f9eedf"),
        stem("gypsophila", -0.03, -0.04, 1.1, 16, 203, 77),
        stem("gypsophila", 0.09, 0.11, 1.06, 30, 46, 86),
        stem("chamomile", -0.08, 0.08, 0.86, 36, 128, 85),
      ],
    },
  },
];
export const cloneArrangement = (value: Arrangement): Arrangement =>
  structuredClone(value);
