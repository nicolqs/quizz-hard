import type { Adventure } from '../engine/types'
import { lostChamber } from './lost-chamber/adventure'

export const adventures: Record<string, Adventure> = { [lostChamber.id]: lostChamber }
export const DEFAULT_ADVENTURE = lostChamber.id
