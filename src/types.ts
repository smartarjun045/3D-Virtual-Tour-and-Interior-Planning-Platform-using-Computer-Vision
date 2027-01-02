import type { ThreeDFloorplannerBlueprint } from './geminiService'

export type Role = 'buyer' | 'builder' | 'owner' | 'admin'

export type PropertyStatus = 'published' | 'review' | 'draft'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  initials: string
  avatar?: string
  linkedAdmin?: boolean
  provider?: 'google' | 'github' | 'email'
}

export type Layout = {items:import('./furnish').FurnitureItemData[];palette:import('./interior').Palette}
export interface Property {
  owned?:boolean
  approvedLayout?:Layout|null
  pendingLayout?:Layout|null
  submittedAt?:number|null
  reviewId?:string|null
  decision?:string|null
  id: string
  title: string
  city: string
  locality: string
  price: number
  area: number
  beds: number
  baths: number
  status: PropertyStatus
  type: string
  image: string
  accent: string
  builder: string
  views: number
  createdAt: string
  verified: boolean
  tags: string[]
  description: string
  blueprintPlan?: string
  rawBlueprint?: ThreeDFloorplannerBlueprint
}

export interface Design {
  id: string
  propertyId: string
  name: string
  wallColor: string
  floorColor: string
  furniture: string[]
  createdAt: string
  planData?: string
}

export interface AppStore {
  properties: Property[]
  designs: Design[]
}
