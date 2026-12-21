'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { supabase, Tip } from '@/lib/supabase'

type ActiveTab = 'horse' | 'greyhound' | 'live'
type RaceGroup = { raceName: string | null; runners: Tip[] }
type TrackGroup = Record<number, RaceGroup>
type Grouped = Record<string, TrackGroup>

type TimelineRace = {
  key: string
  race_type: 'horse' | 'greyhound'
  track: string
  race_num: number
  race_name: string | null
  race_time: string | null
  tip: Tip
}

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

function buildTimeline(tips: Tip[]): TimelineRace[] {
  const map = new Map<string, TimelineRace>()
  for (const tip of tips) {
    if (tip.rank !== 1) continue
    const key = `${tip.race_type}:${tip.track}:${tip.race_num}`
    if (!map.has(key)) {
      map.set(key, {
        key,
        race_type: tip.race_type,
        track: tip.track,
        race_num: tip.race_num,
        race_name: tip.race_name,
        race_time: tip.race_time,
        tip,
      })
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.race_time && b.race_time)
      return new Date(a.race_time).getTime() - new Date(b.race_time).getTime()
    if (a.race_time && !b.race_time) return -1
    if (!a.race_time && b.race_time) return 1
    const tc = a.track.localeCompare(b.track)
    return tc !== 0 ? tc : a.race_num - b.race_num
  })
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
  const d = new Date(iso)
  // No AU race runs midnight–5am local — filter Racing.com placeholder times
  if (d.getHours() < 5) return null
  return d.toLocaleTimeString('en-AU', {
    hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

function SpBadge({ sp, marketProb, isValue }: { sp: number | null; marketProb: number | null; isValue: boolean }) {
  if (sp) {
    // Actual starting price (post-race)
    return (
      <span className={`text-xs tabular-nums w-14 text-right ${isValue ? 'text-yellow-400 font-semibold' : 'text-gray-400'}`}>
        ${sp.toFixed(2)}
      </span>
    )
  }
  if (marketProb && marketProb > 0) {
    // Derived market odds — approximate, from prediction time
    const odds = 1 / marketProb
    return (
      <span className="text-xs tabular-nums w-14 text-right text-gray-600" title="Approx market odds">
        ~${odds.toFixed(2)}
      </span>
    )
  }
  return <span className="text-gray-800 text-xs tabular-nums w-14 text-right">—</span>
}

function TypeBadge({ type }: { type: 'horse' | 'greyhound' }) {
  return type === 'horse'
    ? <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-900/50 text-amber-400 shrink-0">H</span>
    : <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-teal-900/50 text-teal-400 shrink-0">G</span>
}

export default function Home() {
  const [tips, setTips] = useState<Tip[]>([])
  const [activeTab, setActiveTab] = useState<ActiveTab>('horse')
  const [valueOnly, setValueOnly] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(new Date())

  const today = new Date().toLocaleDateString('en-CA')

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
    const dataInterval = setInterval(fetchTips, 60_000)
    const clockInterval = setInterval(() => setNow(new Date()), 30_000)
    return () => {
      clearInterval(dataInterval)
      clearInterval(clockInterval)
    }
  }, [fetchTips])

  // ── Horse / Greyhound tab data ──────────────────────────────────────────
  const typeTips = tips.filter(t => activeTab !== 'live' && t.race_type === activeTab)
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

  // ── Live / Timeline tab data ────────────────────────────────────────────
  const timelineSource = valueOnly ? tips.filter(t => t.is_value_bet || t.rank !== 1 ? t.is_value_bet : true) : tips
  // only rank=1 in timeline; apply value filter to show only value-bet races
  const timelineAll = buildTimeline(valueOnly ? tips.filter(t => t.is_value_bet) : tips)
  const liveRaceCount = timelineAll.length
  const liveWon = timelineAll.filter(r => r.tip.result_position === 1).length
  const liveResultCount = timelineAll.filter(r => r.tip.result_winner !== null).length
  const liveValueCount = timelineAll.filter(r => r.tip.is_value_bet).length

  // Split into completed / upcoming
  const completedRaces = timelineAll.filter(r => r.tip.result_winner !== null)
  const upcomingRaces = timelineAll.filter(r => r.tip.result_winner === null)

  // Find the next race (closest future time, or first untimed upcoming)
  const nextRace = upcomingRaces.find(r => !r.race_time || new Date(r.race_time) >= now)
    ?? upcomingRaces[0]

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
            {(['horse', 'greyhound', 'live'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? 'bg-blue-600 text-white'
                    : 'bg-transparent text-gray-400 hover:text-gray-200'
                }`}
              >
                {tab === 'horse' ? 'Horse' : tab === 'greyhound' ? 'Greyhound' : 'Live'}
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
          {activeTab === 'live' ? (
            <>
              <span>{liveRaceCount} races</span>
              {liveValueCount > 0 && <span className="text-yellow-600">{liveValueCount} value bets</span>}
              {liveResultCount > 0 && (
                <span className="text-emerald-700">{liveWon}/{liveResultCount} won</span>
              )}
            </>
          ) : (
            <>
              <span>{totalRaces} races</span>
              {valueBetCount > 0 && <span className="text-yellow-600">{valueBetCount} value bets</span>}
              {resultCount > 0 && <span className="text-emerald-700">{wonCount}/{resultCount} won</span>}
            </>
          )}
          {lastUpdated && (
            <span className="ml-auto">Updated {formatTime(lastUpdated.toISOString())}</span>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="text-center text-gray-600 py-20 text-sm">Loading...</div>
        ) : activeTab === 'live' ? (
          /* ── Live / Timeline view ─────────────────────────────────────── */
          liveRaceCount === 0 ? (
            <div className="text-center text-gray-600 py-20 text-sm">No tips yet today.</div>
          ) : (
            <div className="space-y-1">
              {/* Completed races */}
              {completedRaces.map(race => {
                const { tip } = race
                const won = tip.result_position === 1
                const time = formatRaceTime(race.race_time)
                return (
                  <div
                    key={race.key}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border opacity-50 ${
                      won ? 'border-emerald-800/40 bg-emerald-950/20' : 'border-gray-800/40 bg-gray-900/20'
                    }`}
                  >
                    <span className="text-[11px] text-gray-600 w-16 shrink-0 tabular-nums">
                      {time ?? '——'}
                    </span>
                    <TypeBadge type={race.race_type} />
                    <span className="text-[11px] text-gray-600 shrink-0 max-w-[90px] truncate">{race.track}</span>
                    <span className="text-xs font-bold text-gray-600 shrink-0">R{race.race_num}</span>
                    <span className="flex-1 text-sm font-medium text-gray-500 truncate">{tip.runner_name}</span>
                    <span className="text-xs text-gray-700 tabular-nums w-10 text-right">
                      {(tip.model_prob * 100).toFixed(1)}%
                    </span>
                    <SpBadge sp={tip.sp} marketProb={tip.market_prob} isValue={tip.is_value_bet} />
                    {won ? (
                      <span className="text-[11px] text-emerald-500 font-medium shrink-0 w-8 text-right">WON</span>
                    ) : (
                      <span className="text-[11px] text-gray-700 shrink-0 w-8 text-right truncate">
                        {tip.result_winner ? tip.result_winner.split(' ')[0] : ''}
                      </span>
                    )}
                  </div>
                )
              })}

              {/* Up Next divider */}
              {completedRaces.length > 0 && upcomingRaces.length > 0 && (
                <div className="flex items-center gap-3 py-2">
                  <div className="flex-1 h-px bg-blue-900/40" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-500">
                    Up Next
                  </span>
                  <div className="flex-1 h-px bg-blue-900/40" />
                </div>
              )}

              {/* Upcoming races */}
              {upcomingRaces.map(race => {
                const { tip } = race
                const time = formatRaceTime(race.race_time)
                const isNext = race.key === nextRace?.key
                return (
                  <div
                    key={race.key}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border transition-colors ${
                      isNext
                        ? 'border-blue-700/60 bg-blue-950/30'
                        : tip.is_value_bet
                        ? 'border-yellow-800/40 bg-gray-900/60'
                        : 'border-gray-800/60 bg-gray-900/40'
                    }`}
                  >
                    <span className={`text-[11px] w-16 shrink-0 tabular-nums ${
                      isNext ? 'text-blue-400 font-medium' : 'text-blue-500/60'
                    }`}>
                      {time ?? '——'}
                    </span>
                    <TypeBadge type={race.race_type} />
                    <span className="text-[11px] text-gray-500 shrink-0 max-w-[90px] truncate">{race.track}</span>
                    <span className={`text-xs font-bold shrink-0 ${isNext ? 'text-gray-200' : 'text-gray-400'}`}>
                      R{race.race_num}
                    </span>
                    <span className={`flex-1 text-sm font-medium truncate ${isNext ? 'text-white' : 'text-gray-200'}`}>
                      {tip.runner_name}
                    </span>
                    <span className="text-xs text-gray-500 tabular-nums w-10 text-right">
                      {(tip.model_prob * 100).toFixed(1)}%
                    </span>
                    <SpBadge sp={tip.sp} marketProb={tip.market_prob} isValue={tip.is_value_bet} />
                    {tip.is_value_bet ? (
                      <span className="text-yellow-500 text-xs shrink-0 w-3 text-right">★</span>
                    ) : (
                      <span className="w-3 shrink-0" />
                    )}
                  </div>
                )
              })}

              {upcomingRaces.length === 0 && (
                <div className="text-center text-gray-600 py-8 text-sm">All races complete for today.</div>
              )}
            </div>
          )
        ) : (
          /* ── Horse / Greyhound grouped view ───────────────────────────── */
          Object.keys(grouped).length === 0 ? (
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
                                  <SpBadge sp={runner.sp} marketProb={runner.market_prob} isValue={runner.is_value_bet} />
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
          )
        )}

        <p className="text-center text-[10px] text-gray-800 mt-10 pb-6">
          Refreshes every 60s · Tips update every ~15 min
        </p>
      </div>
    </main>
  )
}
