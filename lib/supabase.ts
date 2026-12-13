import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseKey)

export type Tip = {
  id: string
  tip_date: string
  race_type: 'horse' | 'greyhound'
  track: string
  race_num: number
  race_name: string | null
  snapshot_time: string
  runner_name: string
  model_prob: number
  market_prob: number | null
  sp: number | null
  edge: number | null
  rank: number
  is_value_bet: boolean
  result_position: number | null
  result_winner: string | null
  race_time: string | null
}
