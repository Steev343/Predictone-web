'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase, Tip } from '@/lib/supabase'

type DayStat = {
  date: string
  races: number
  winners: number
  placed: number
  withResult: number
  spTips: number
  spReturn: number
  valueTips: number
  valueWins: number
}

function buildDayStat(date: string, tips: Tip[]): DayStat {
  const races = new Set(tips.map(t => `${t.track}:${t.race_num}`)).size
  const withResult = tips.filter(t => t.result_position !== null).length
  const winners = tips.filter(t => t.result_position === 1).length
  const placed = tips.filter(t => t.result_position !== null && t.result_position <= 3).length
  const spScored = tips.filter(t => t.sp !== null && t.result_position !== null)
  const spReturn = spScored.filter(t => t.result_position === 1).reduce((s, t) => s + t.sp!, 0)
  const vt = tips.filter(t => t.is_value_bet && t.result_position !== null)
  return {
    date,
    races,
    withResult,
    winners,
    placed,
    spTips: spScored.length,
    spReturn,
    valueTips: vt.length,
    valueWins: vt.filter(t => t.result_position === 1).length,
  }
}

function roi(spTips: number, spReturn: number): number | null {
  if (!spTips) return null
  return (spReturn - spTips) / spTips * 100
}

function pct(n: number, d: number): string {
  if (!d) return '—'
  return (n / d * 100).toFixed(1) + '%'
}

function formatDay(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-AU', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
}

export default function Results() {
  const [tips, setTips] = useState<Tip[]>([])
  const [activeType, setActiveType] = useState<'horse' | 'greyhound'>('horse')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const today = new Date().toLocaleDateString('en-CA')
      const from = new Date()
      from.setDate(from.getDate() - 14)
      const fromStr = from.toLocaleDateString('en-CA')

      const { data, error } = await supabase
        .from('tips')
        .select('tip_date,race_type,track,race_num,rank,result_position,sp,is_value_bet,result_winner')
        .gte('tip_date', fromStr)
        .lt('tip_date', today)
        .eq('rank', 1)
        .order('tip_date', { ascending: false })

      if (!error && data) setTips(data as Tip[])
      setLoading(false)
    }
    load()
  }, [])

  const typeTips = tips.filter(t => t.race_type === activeType)

  // Group by date
  const byDate: Record<string, Tip[]> = {}
  for (const tip of typeTips) {
    if (!byDate[tip.tip_date]) byDate[tip.tip_date] = []
    byDate[tip.tip_date].push(tip)
  }
  const dayStats = Object.entries(byDate)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, tips]) => buildDayStat(date, tips))

  // 14-day totals
  const total = dayStats.reduce(
    (acc, d) => ({
      races: acc.races + d.races,
      withResult: acc.withResult + d.withResult,
      winners: acc.winners + d.winners,
      placed: acc.placed + d.placed,
      spTips: acc.spTips + d.spTips,
      spReturn: acc.spReturn + d.spReturn,
      valueTips: acc.valueTips + d.valueTips,
      valueWins: acc.valueWins + d.valueWins,
    }),
    { races: 0, withResult: 0, winners: 0, placed: 0, spTips: 0, spReturn: 0, valueTips: 0, valueWins: 0 }
  )
  const totalRoi = roi(total.spTips, total.spReturn)

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <div className="border-b border-gray-800 px-4 py-4 sticky top-0 bg-gray-950/95 backdrop-blur z-10">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-bold tracking-widest uppercase">Predictone</h1>
            <div className="flex text-sm border border-gray-800 rounded-lg overflow-hidden">
              <Link
                href="/"
                className="px-3 py-1.5 text-gray-500 hover:text-gray-200 transition-colors"
              >
                Today
              </Link>
              <span className="px-3 py-1.5 bg-blue-600 text-white">Results</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5">
        {/* Race type tabs */}
        <div className="flex rounded-lg border border-gray-800 overflow-hidden w-fit mb-5">
          {(['horse', 'greyhound'] as const).map(type => (
            <button
              key={type}
              onClick={() => setActiveType(type)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                activeType === type
                  ? 'bg-blue-600 text-white'
                  : 'bg-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              {type === 'horse' ? 'Horse' : 'Greyhound'}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-gray-600 py-20 text-sm">Loading…</div>
        ) : dayStats.length === 0 ? (
          <div className="text-center text-gray-600 py-20 text-sm">No results in the last 14 days.</div>
        ) : (
          <>
            {/* 14-day summary card */}
            <div className="rounded-xl border border-gray-800 bg-gray-900/60 px-4 py-4 mb-6">
              <p className="text-[10px] uppercase tracking-widest text-gray-600 mb-3">
                14-day summary · {total.races} races
              </p>
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <p className="text-xl font-bold">{pct(total.winners, total.withResult)}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">Win rate</p>
                </div>
                <div>
                  <p className="text-xl font-bold">{pct(total.placed, total.withResult)}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">Place rate</p>
                </div>
                <div>
                  <p className={`text-xl font-bold ${totalRoi === null ? '' : totalRoi >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {totalRoi !== null ? (totalRoi >= 0 ? '+' : '') + totalRoi.toFixed(1) + '%' : '—'}
                  </p>
                  <p className="text-[11px] text-gray-600 mt-0.5">ROI at SP</p>
                </div>
                <div>
                  <p className="text-xl font-bold">{pct(total.valueWins, total.valueTips)}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">Value hit%</p>
                </div>
              </div>
            </div>

            {/* Daily breakdown */}
            <div className="space-y-2">
              {dayStats.map(d => {
                const r = roi(d.spTips, d.spReturn)
                const winPct = d.withResult ? d.winners / d.withResult * 100 : null
                return (
                  <div key={d.date} className="rounded-xl border border-gray-800 bg-gray-900/40 px-4 py-3">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-sm font-medium text-gray-200">{formatDay(d.date)}</span>
                      <span className="text-xs text-gray-700">{d.races} races</span>
                    </div>
                    <div className="flex items-baseline gap-5">
                      <div>
                        <span className={`text-sm font-semibold ${winPct !== null && winPct >= 35 ? 'text-emerald-400' : 'text-gray-300'}`}>
                          {winPct !== null ? winPct.toFixed(1) + '%' : '—'}
                        </span>
                        <span className="text-[11px] text-gray-700 ml-1">win</span>
                      </div>
                      <div>
                        <span className="text-sm font-semibold text-gray-400">
                          {pct(d.placed, d.withResult)}
                        </span>
                        <span className="text-[11px] text-gray-700 ml-1">place</span>
                      </div>
                      <div>
                        <span className={`text-sm font-semibold ${r === null ? 'text-gray-600' : r >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {r !== null ? (r >= 0 ? '+' : '') + r.toFixed(1) + '%' : '—'}
                        </span>
                        <span className="text-[11px] text-gray-700 ml-1">ROI</span>
                      </div>
                      <span className="ml-auto text-xs text-gray-700">
                        {d.winners}/{d.withResult} won
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}

        <p className="text-center text-[10px] text-gray-800 mt-10 pb-6">
          Rolling 14-day window · Top picks only · Excludes today
        </p>
      </div>
    </main>
  )
}
