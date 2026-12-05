// Constants for the comparison card (08). Every value was read from the source page on the
// `accessed` date. Option (b), food energy, is left out: the USDA FoodData Central pages and API
// could not be reached from the build machine on 2026-12-05 and the Wikipedia pages read do not
// state per-item energy, so no food constant could be verified.

export interface ComparisonConstant {
  id: string;
  kind: "route" | "film";
  label: string;
  value: number;
  unit: "km" | "min";
  sourceUrl: string;
  accessed: string;
  note: string;
}

export const COMPARISONS: ComparisonConstant[] = [
  {
    id: "marathon",
    kind: "route",
    label: "a marathon",
    value: 42.195,
    unit: "km",
    sourceUrl: "https://en.wikipedia.org/wiki/Marathon",
    accessed: "2026-12-05",
    note: "Lead: a distance of 42.195 kilometres.",
  },
  {
    id: "appalachian-trail",
    kind: "route",
    label: "the Appalachian Trail",
    value: 3536.4,
    unit: "km",
    sourceUrl: "https://en.wikipedia.org/wiki/Appalachian_Trail",
    accessed: "2026-12-05",
    note: "Infobox length: 2,197.4 mi (3,536.4 km) in 2024.",
  },
  {
    id: "great-wall",
    kind: "route",
    label: "the Great Wall of China",
    value: 21196.18,
    unit: "km",
    sourceUrl: "https://en.wikipedia.org/wiki/Great_Wall_of_China",
    accessed: "2026-12-05",
    note: "Infobox size: 21,196.18 km in total.",
  },
  {
    id: "lotr-theatrical",
    kind: "film",
    label: "the Lord of the Rings films",
    value: 558,
    unit: "min",
    sourceUrl: "https://en.wikipedia.org/wiki/The_Lord_of_the_Rings_(film_series)",
    accessed: "2026-12-05",
    note: "Infobox running time: 558 minutes (theatrical). The extended total is stated two ways on the page (683 and 686 minutes), so it is not used.",
  },
  {
    id: "harry-potter",
    kind: "film",
    label: "all eight Harry Potter films",
    value: 1179,
    unit: "min",
    sourceUrl: "https://en.wikipedia.org/wiki/Harry_Potter_(film_series)",
    accessed: "2026-12-05",
    note: "Infobox running time: 1,179 minutes.",
  },
];
