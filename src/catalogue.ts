import { extraProducts, studioModels } from './studioModels'
import { additions } from './additions'
export interface CatalogItemDef {
  name: string
  category:
    | 'plant'
    | 'counter'
    | 'bed'
    | 'sofa'
    | 'tv'
    | 'table'
    | 'chair'
    | 'lamp'
    | 'wardrobe'
    | 'rug'
    | 'bath'
    | 'toilet'
    | 'shower'
    | 'desk'
  targetRoom: 'master' | 'guest' | 'living' | 'kitchen' | 'bathroom'
  icon: string
  description: string
  tag: string
  style?: string
  price?: number
}

export const CATALOG_ITEMS: CatalogItemDef[] = [
  {
    name: 'Kitchen cabinets',
    category: 'counter',
    targetRoom: 'kitchen',
    icon: '◫',
    description: 'Worktop, sink and upper cabinets',
    tag: 'Kitchen',
    price: 38000,
  },
  {
    name: 'Potted palm',
    category: 'plant',
    targetRoom: 'living',
    icon: '♧',
    description: 'Tall indoor foliage in a ceramic planter',
    tag: 'Living',
    price: 1700,
  },
  // Master Bedroom Items
  {
    name: 'Full Bed',
    category: 'bed',
    targetRoom: 'master',
    icon: '🛏️',
    description: 'Upholstered bed with a channel headboard and layered bedding',
    tag: 'Master Bed',
    style: 'Modern',
    price: 48000,
  },
  {
    name: 'Wardrobe',
    category: 'wardrobe',
    targetRoom: 'master',
    icon: '📦',
    description: 'Two-door tall storage wardrobe with brass handles',
    tag: 'Master Bed',
    style: 'Modern',
    price: 38000,
  },
  {
    name: 'Nightstand',
    category: 'table',
    targetRoom: 'master',
    icon: '🗄️',
    description: 'Compact wooden nightstand with a globe lamp',
    tag: 'Master Bed',
    style: 'Scandinavian',
    price: 12000,
  },

  // Guest Bedroom Items
  {
    name: 'Guest Bed',
    category: 'bed',
    targetRoom: 'guest',
    icon: '🛏️',
    description: 'Comfortable queen bed with linen headboard for guest suite',
    tag: 'Guest Bed',
    style: 'Scandinavian',
    price: 36000,
  },
  {
    name: 'Study Desk',
    category: 'desk',
    targetRoom: 'guest',
    icon: '💻',
    description: 'Ergonomic study desk with solid oak top for work and reading',
    tag: 'Guest Bed',
    style: 'Modern',
    price: 24000,
  },
  {
    name: 'Closet',
    category: 'wardrobe',
    targetRoom: 'guest',
    icon: '🚪',
    description: 'Minimalist guest closet storage unit with coat rack',
    tag: 'Guest Bed',
    style: 'Minimal',
    price: 22000,
  },

  // Bathroom Items
  {
    name: 'Bathtub',
    category: 'bath',
    targetRoom: 'bathroom',
    icon: '🛁',
    description:
      'Deep ergonomic oval soaking tub with chrome freestanding faucet',
    tag: 'Bathroom',
    style: 'Luxury',
    price: 55000,
  },
  {
    name: 'Vanity',
    category: 'table',
    targetRoom: 'bathroom',
    icon: '🪞',
    description: 'Sleek dark vanity with porcelain basin and lighted mirror',
    tag: 'Bathroom',
    style: 'Modern',
    price: 28000,
  },
  {
    name: 'Toilet',
    category: 'toilet',
    targetRoom: 'bathroom',
    icon: '🚽',
    description: 'Compact white porcelain commode with soft-close seat',
    tag: 'Bathroom',
    style: 'Minimal',
    price: 16000,
  },
  {
    name: 'Shower',
    category: 'shower',
    targetRoom: 'bathroom',
    icon: '🚿',
    description: 'Tempered glass walk-in shower with rain showerhead',
    tag: 'Bathroom',
    style: 'Modern',
    price: 32000,
  },

  // Living Room Items
  {
    name: 'L-Sofa',
    category: 'sofa',
    targetRoom: 'living',
    icon: '🛋️',
    description: 'L-shape performance fabric sofa with deep seat cushions',
    tag: 'Living',
    style: 'Japandi',
    price: 62000,
  },
  {
    name: 'Sofa',
    category: 'sofa',
    targetRoom: 'living',
    icon: '🛋️',
    description: 'Three-seater tailored sofa with soft textured weave',
    tag: 'Living',
    style: 'Modern',
    price: 46000,
  },
  {
    name: 'Smart TV',
    category: 'tv',
    targetRoom: 'living',
    icon: '📺',
    description: 'Low-profile walnut credenza with 65-inch OLED TV display',
    tag: 'Living',
    style: 'Modern',
    price: 54000,
  },
  {
    name: 'Table',
    category: 'table',
    targetRoom: 'living',
    icon: '🪵',
    description: 'Calacatta marble top coffee table with gold metal legs',
    tag: 'Living',
    style: 'Luxury',
    price: 32000,
  },
  {
    name: 'Armchair',
    category: 'chair',
    targetRoom: 'living',
    icon: '🪑',
    description: 'Comfortable accent armchair with curved backrest',
    tag: 'Living',
    style: 'Scandinavian',
    price: 18500,
  },
  {
    name: 'Lounge',
    category: 'chair',
    targetRoom: 'living',
    icon: '🪑',
    description: 'Plush crimson reading armchair with brass legs',
    tag: 'Living',
    style: 'Luxury',
    price: 24000,
  },
  {
    name: 'Lamp',
    category: 'lamp',
    targetRoom: 'living',
    icon: '💡',
    description: 'Warm glowing ambient floor lamp with brass tripod pole',
    tag: 'Living',
    style: 'Modern',
    price: 11000,
  },
  {
    name: 'Rug',
    category: 'rug',
    targetRoom: 'living',
    icon: '🟫',
    description: 'Plush hand-knotted acoustic geometric area rug',
    tag: 'Living',
    style: 'Scandinavian',
    price: 19000,
  },

  // Kitchen & Dining Items
  {
    name: 'Dining',
    category: 'table',
    targetRoom: 'kitchen',
    icon: '🍽️',
    description: 'Solid oak live-edge dining table with 4 ergonomic chairs',
    tag: 'Kitchen/Dining',
    style: 'Scandinavian',
    price: 44000,
  },
  {
    name: 'Bistro',
    category: 'table',
    targetRoom: 'kitchen',
    icon: '☕',
    description: 'Round pedestal table for a compact dining nook',
    tag: 'Kitchen/Dining',
    style: 'Modern',
    price: 21000,
  },
  ...additions,
  ...extraProducts,
]
for (const item of CATALOG_ITEMS) {
  const detail = studioModels.get(item.name)
  if (detail?.upgrade) item.description = detail.description
}
const groups: Record<CatalogItemDef['category'], string> = {
  chair: 'Seating',
  sofa: 'Sofas',
  table: 'Tables',
  desk: 'Desks',
  plant: 'Plants',
  bed: 'Beds',
  lamp: 'Lighting',
  wardrobe: 'Storage',
  rug: 'Rugs',
  tv: 'Electronics',
  counter: 'Kitchen',
  bath: 'Bathroom',
  shower: 'Bathroom',
  toilet: 'Bathroom',
}
export function department(item: CatalogItemDef) {
  if (studioModels.get(item.name)?.upgrade === false) return item.tag
  if (['Double-door fridge', 'Front-load washer'].includes(item.name))
    return 'Appliances'
  if (item.name === 'Cheval mirror') return 'Decor'
  if (['Towel ladder', 'Vanity'].includes(item.name)) return 'Bathroom'
  return groups[item.category]
}

export function modelCard(index: number) {
  const model = studioModels.get(CATALOG_ITEMS[index]?.name)
  if (model)
    return {
      backgroundImage: `url(${import.meta.env.BASE_URL}interior/collection/studio.webp)`,
      backgroundSize: '400% 1200%',
      backgroundPosition:
        ((model.index % 4) * 100) / 3 +
        '% ' +
        (Math.floor(model.index / 4) * 100) / 11 +
        '%',
    }
  return {
    backgroundImage: `url(${import.meta.env.BASE_URL}tours/catalogue.webp)`,
    backgroundSize: '400% 1000%',
    backgroundPosition:
      ((index % 4) * 100) / 3 + '% ' + (Math.floor(index / 4) * 100) / 9 + '%',
  }
}
