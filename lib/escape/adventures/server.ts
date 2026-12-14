import 'server-only'
import type { AdventureServer } from '../engine/types'
import { lostChamberServer } from './lost-chamber/solutions.server'

export const adventureServers: Record<string, AdventureServer> = { 'lost-chamber': lostChamberServer }
