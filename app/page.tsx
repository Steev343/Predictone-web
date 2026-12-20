'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { supabase, Tip } from '@/lib/supabase'

type RaceGroup = { raceName: string | null; runners: Tip[] }
type TrackGroup = Record<number, RaceGroup>
type Grouped = Record<string, TrackGroup>

function groupTips(tips: Tip[]): Grouped {
  const g: Grouped = {}
  for (const tip of tips) {
    if (!g[tip.track]) g[tip.track] = {}
    if (!g[tip.track][tip.race_num]) {
      g[tip.track][tip.race_num] = { raceName: tip.race_name, runners: [] }
    }
    g[tip.track][tip.race_num].runners.push(tip)
  }
  for (const track of Object.values(g)) {
    for (const race of Object.values(track)) {
      race.runners.sort((a, b) => a.rank - b.rank)
    }
  }
  return g
}

function formatDate(d: Date) {
  return d.toLocaleDateString('en-AU', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })
}

function formatRaceTime(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleTimeString('en-AU', {
    hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: 'Australia/Sydney',
  })
}

function SpBadge({ sp, isValue }: { sp: number | null; isValue: boolean }) {
  if (!sp) return <span className="text-gray-700 text-xs tabular-nums w-14 text-right">—</span>
  return (
    <span className={`text-xs tabular-nums w-14 text-right ${isValue ? 'text-yellow-400 font-semibold' : 'text-gray-500'}`}>
      ${sp.toFixed(2)}
    </span>
  )
}

export default function Home() {
  const [tips, setTips] = useState<Tip[]>([])
  const [activeType, setActiveType] = useState<'horse' | 'greyhound'>('horse')
  const [valueOnly, setValueOnly] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [loading, setLoading] = useState(true)

  const today = new Date().toLocaleDateString('en-CA') // YYYY-MM-DD in local time

  const fetchTips = useCallback(async () => {
    const { data, error } = await supabase
      .from('tips')
      .select('*')
      .eq('tip_date', today)
      .order('track')
      .order('race_num')
      .order('rank')

    if (!error && data) {
      setTips(data as Tip[])
      setLastUpdated(new Date())
    }
    setLoading(false)
  }, [today])

  useEffect(() => {
    fetchTips()
    const interval = setInterval(fetchTips, 60_000)
    return () => clearInterval(interval)
  }, [fetchTips])

  const typeTips = tips.filter(t => t.race_type === activeType)
  const displayTips = valueOnly ? typeTips.filter(t => t.is_value_bet || t.rank === 1) : typeTips

  // For value-only: only show races that have a value bet
  const grouped = groupTips(
    valueOnly
      ? (() => {
          const valueTracks = new Set(typeTips.filter(t => t.is_value_bet).map(t => `${t.track}:${t.race_num}`))
          return typeTips.filter(t => valueTracks.has(`${t.track}:${t.race_num}`))
        })()
      : typeTips
  )

  const totalRaces = new Set(typeTips.map(t => `${t.track}:${t.race_num}`)).size
  const valueBetCount = typeTips.filter(t => t.is_value_bet).length
  const wonCount = typeTips.filter(t => t.rank === 1 && t.result_position === 1).length
  const resultCount = typeTips.filter(t => t.rank === 1 && t.result_winner).length

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <div className="border-b border-gray-800 px-4 py-4 sticky top-0 bg-gray-950/95 backdrop-blur z-10">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-lg font-bold tracking-widest uppercase">Predictone</h1>
              <p className="text-xs text-gray-500 mt-0.5">{formatDate(new Date())}</p>
            </div>
            <div className="flex text-sm border border-gray-800 rounded-lg overflow-hidden">
              <span className="px-3 py-1.5 bg-blue-600 text-white">Today</span>
              <Link
                href="/results"
                className="px-3 py-1.5 text-gray-500 hover:text-gray-200 transition-colors"
              >
                Results
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5">
        {/* Controls */}
        <div className="flex items-center gap-2 mb-5">
          <div className="flex rounded-lg border border-gray-800 overflow-hidden">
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
          <button
            onClick={() => setValueOnly(v => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm border transition-colors ${
              valueOnly
                ? 'bg-yellow-500/15 border-yellow-500/40 text-yellow-400'
                : 'bg-transparent border-gray-800 text-gray-500 hover:text-gray-300'
            }`}
          >
            ★ Value
          </button>
        </div>

        {/* Stats row */}
        <div className="flex gap-4 text-xs text-gray-600 mb-5">
          <span>{totalRaces} races</span>
          {valueBetCount > 0 && (
            <span className="text-yellow-600">{valueBetCount} value bets</span>
          )}
          {resultCount > 0 && (
            <span className="text-emerald-700">{wonCount}/{resultCount} won</span>
          )}
          {lastUpdated && (
            <span className="ml-auto">
              Updated {formatTime(lastUpdated.toISOString())}
            </span>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="text-center text-gray-600 py-20 text-sm">Loading...</div>
        ) : Object.keys(grouped).length === 0 ? (
          <div className="text-center text-gray-600 py-20 text-sm">
            {valueOnly ? 'No value bets yet — check back once SP is available.' : 'No tips yet today.'}
          </div>
        ) : (
          Object.entries(grouped)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([track, races]) => (
              <div key={track} className="mb-7">
                <h2 className="text-[10px] font-semibold uppercase tracking-widest text-gray-600 mb-2 px-1">
                  {track}
                </h2>
                <div className="space-y-2">
                  {Object.entries(races)
                    .sort(([a, ra], [b, rb]) => {
                      const ta = ra.runners[0]?.race_time
                      const tb = rb.runners[0]?.race_time
                      if (ta && tb) return new Date(ta).getTime() - new Date(tb).getTime()
                      return +a - +b
                    })
                    .map(([raceNum, { raceName, runners }]) => {
                      const top = runners[0]
                      const hasResult = !!top?.result_winner
                      const won = top?.result_position === 1
                      const hasValue = runners.some(r => r.is_value_bet)
                      const raceTimeStr = formatRaceTime(top?.race_time ?? null)

                      return (
                        <div
                          key={raceNum}
                          className={`rounded-xl border px-3 py-3 transition-opacity ${
                            won
                              ? 'border-emerald-800/60 bg-emerald-950/40'
                              : hasResult
                              ? 'border-gray-800/60 bg-gray-900/20 opacity-60'
                              : hasValue
                              ? 'border-yellow-800/40 bg-gray-900/60'
                              : 'border-gray-800/60 bg-gray-900/40'
                          }`}
                        >
                          {/* Race header */}
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-bold text-gray-400 shrink-0">R{raceNum}</span>
                              {raceTimeStr && (
                                <span className="text-[11px] text-blue-500/70 shrink-0">{raceTimeStr}</span>
                              )}
                              {raceName && (
                                <span className="text-[11px] text-gray-600 truncate">{raceName}</span>
                              )}
                            </div>
                            <div className="shrink-0 ml-2">
                              {won && (
                                <span className="text-[11px] text-emerald-400 font-medium">WON</span>
                              )}
                              {hasResult && !won && (
                                <span className="text-[11px] text-gray-600 truncate max-w-[100px] block text-right">
                                  {top.result_winner}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Runners */}
                          <div className="space-y-1.5">
                            {runners.map(runner => (
                              <div
                                key={runner.id}
                                className={`flex items-center gap-2 ${
                                  runner.rank === 1 ? 'text-gray-100' : 'text-gray-500'
                                }`}
                              >
                                <span className="text-[10px] text-gray-700 w-3 shrink-0 tabular-nums">
                                  {runner.rank}
                                </span>
                                <span className="flex-1 text-sm font-medium truncate">
                                  {runner.runner_name}
                                </span>
                                <span className="text-xs text-gray-600 tabular-nums w-12 text-right">
                                  {(runner.model_prob * 100).toFixed(1)}%
                                </span>
                                <SpBadge sp={runner.sp} isValue={runner.is_value_bet} />
                                {runner.is_value_bet ? (
                                  <span className="text-yellow-500 text-xs shrink-0">★</span>
                                ) : (
                                  <span className="w-3 shrink-0" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>
            ))
        )}

        <p className="text-center text-[10px] text-gray-800 mt-10 pb-6">
          Refreshes every 60s · Tips update every ~15 min
        </p>
      </div>
    </main>
  )
}
