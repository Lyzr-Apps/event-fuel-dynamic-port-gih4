'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, cronToHuman, triggerScheduleNow } from '@/lib/scheduler'
import type { Schedule } from '@/lib/scheduler'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
// Tabs available if needed: import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Label } from '@/components/ui/label'
// Textarea available if needed: import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

import { FiGrid, FiCalendar, FiMapPin, FiBell, FiMessageCircle, FiClock, FiPlay, FiSearch, FiPlus, FiEdit, FiTrash2, FiSend, FiChevronRight, FiAlertTriangle, FiX, FiCheck, FiInfo } from 'react-icons/fi'
import { BsFuelPump, BsGeoAlt, BsPeople, BsCalendarEvent } from 'react-icons/bs'
import { AiOutlineLoading3Quarters } from 'react-icons/ai'

// ─── TYPES ──────────────────────────────────────────────────────────────────────

interface EventItem {
  event_name: string
  date: string
  time: string
  city: string
  venue: string
  latitude: number
  longitude: number
  event_type: string
  estimated_capacity: number
  description: string
  source: string
}

interface ScraperResponse {
  events: EventItem[]
  scrape_date: string
  total_events_found: number
  cities_covered: string[]
  summary: string
}

interface AlertItem {
  alert_id: string
  event_name: string
  event_date: string
  event_type: string
  event_city: string
  event_venue: string
  event_latitude: number
  event_longitude: number
  estimated_capacity: number
  station_name: string
  station_brand: string
  station_city: string
  station_latitude: number
  station_longitude: number
  distance_km: number
  priority: string
  recommendations: string[]
}

interface AlertResponse {
  alerts: AlertItem[]
  total_alerts: number
  critical_count: number
  high_count: number
  medium_count: number
  analysis_date: string
  events_analyzed: number
  stations_analyzed: number
  summary: string
}

interface StationItem {
  id: string
  name: string
  brand: string
  city: string
  lat: number
  lng: number
  radius: number
  address: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  events_mentioned?: Array<{ event_name: string; date: string; city: string; event_type: string; relevance: string }>
  recommendations?: string[]
  follow_up_questions?: string[]
  timestamp: string
}

// ─── CONSTANTS ──────────────────────────────────────────────────────────────────

const AGENT_EVENT_SCRAPER = '699f62c94b34ff0a9387f8a2'
const AGENT_STATION_ALERT = '699f62c99f74fd1112e2b517'
const AGENT_EVENT_INQUIRY = '699f62cafb2644accb2d6786'

const SCHEDULE_EVENT_SCRAPER = '699f62d5399dfadeac39a107'
const SCHEDULE_STATION_ALERT = '699f62d5399dfadeac39a10a'

const DEFAULT_STATIONS: StationItem[] = [
  { id: '1', name: 'Shell Ain Diab', brand: 'Shell', city: 'Casablanca', lat: 33.5833, lng: -7.6666, radius: 5, address: 'Bd de la Corniche, Casablanca' },
  { id: '2', name: 'Afriquia Gueliz', brand: 'Afriquia', city: 'Marrakech', lat: 31.6340, lng: -8.0116, radius: 5, address: 'Avenue Mohammed V, Marrakech' },
  { id: '3', name: 'Total Agdal', brand: 'Total', city: 'Rabat', lat: 33.9868, lng: -6.8636, radius: 5, address: 'Avenue Fal Ould Oumeir, Rabat' },
  { id: '4', name: 'Shell Tanger Med', brand: 'Shell', city: 'Tanger', lat: 35.7721, lng: -5.8029, radius: 5, address: 'Route de Malabata, Tanger' },
  { id: '5', name: 'Afriquia Fes', brand: 'Afriquia', city: 'Fes', lat: 34.0331, lng: -5.0003, radius: 5, address: 'Avenue Hassan II, Fes' },
  { id: '6', name: 'Winxo Agadir', brand: 'Winxo', city: 'Agadir', lat: 30.4278, lng: -9.5981, radius: 5, address: 'Boulevard Mohammed V, Agadir' },
]

const SAMPLE_EVENTS: EventItem[] = [
  { event_name: 'Festival Mawazine', date: '2025-06-20', time: '20:00', city: 'Rabat', venue: 'OLM Souissi', latitude: 33.9716, longitude: -6.8498, event_type: 'Festival', estimated_capacity: 50000, description: 'Festival international de musique avec des artistes du monde entier.', source: 'mawazine.ma' },
  { event_name: 'Marathon de Casablanca', date: '2025-03-15', time: '07:00', city: 'Casablanca', venue: 'Boulevard de la Corniche', latitude: 33.5950, longitude: -7.6187, event_type: 'Sport', estimated_capacity: 15000, description: 'Course annuelle a travers les rues de Casablanca.', source: 'casablancamarathon.ma' },
  { event_name: 'Salon Auto Expo', date: '2025-04-10', time: '10:00', city: 'Casablanca', venue: 'OFEC', latitude: 33.5731, longitude: -7.5898, event_type: 'Exposition', estimated_capacity: 8000, description: 'Exposition automobile internationale.', source: 'autoexpo.ma' },
  { event_name: 'Concert Amazigh', date: '2025-03-22', time: '19:00', city: 'Agadir', venue: 'Theatre de Verdure', latitude: 30.4202, longitude: -9.5982, event_type: 'Concert', estimated_capacity: 3000, description: 'Concert de musique amazighe traditionnelle et moderne.', source: 'agadirevents.ma' },
  { event_name: 'Festival du Film', date: '2025-05-01', time: '18:00', city: 'Marrakech', venue: 'Palais des Congres', latitude: 31.6295, longitude: -8.0087, event_type: 'Festival', estimated_capacity: 5000, description: 'Festival international du film de Marrakech.', source: 'festivalfilmmarrakech.ma' },
]

const SAMPLE_ALERTS: AlertItem[] = [
  { alert_id: 'A001', event_name: 'Marathon de Casablanca', event_date: '2025-03-15', event_type: 'Sport', event_city: 'Casablanca', event_venue: 'Boulevard de la Corniche', event_latitude: 33.5950, event_longitude: -7.6187, estimated_capacity: 15000, station_name: 'Shell Ain Diab', station_brand: 'Shell', station_city: 'Casablanca', station_latitude: 33.5833, station_longitude: -7.6666, distance_km: 1.8, priority: 'critique', recommendations: ['Augmenter le stock de carburant de 40%', 'Deployer du personnel supplementaire', 'Preparer des promotions evenementielles'] },
  { alert_id: 'A002', event_name: 'Festival du Film', event_date: '2025-05-01', event_type: 'Festival', event_city: 'Marrakech', event_venue: 'Palais des Congres', event_latitude: 31.6295, event_longitude: -8.0087, estimated_capacity: 5000, station_name: 'Afriquia Gueliz', station_brand: 'Afriquia', station_city: 'Marrakech', station_latitude: 31.6340, station_longitude: -8.0116, distance_km: 2.5, priority: 'haute', recommendations: ['Prevoir un stock supplementaire de 25%', 'Informer le personnel des horaires du festival'] },
  { alert_id: 'A003', event_name: 'Concert Amazigh', event_date: '2025-03-22', event_type: 'Concert', event_city: 'Agadir', event_venue: 'Theatre de Verdure', event_latitude: 30.4202, event_longitude: -9.5982, estimated_capacity: 3000, station_name: 'Winxo Agadir', station_brand: 'Winxo', station_city: 'Agadir', station_latitude: 30.4278, station_longitude: -9.5981, distance_km: 0.9, priority: 'critique', recommendations: ['Stock critique - augmenter de 50%', 'Personnel supplementaire pour la soiree'] },
]

// ─── HELPERS ────────────────────────────────────────────────────────────────────

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function priorityColor(priority: string): string {
  const p = (priority ?? '').toLowerCase()
  if (p === 'critique' || p === 'critical') return 'bg-red-900/40 text-red-300 border-red-700/50'
  if (p === 'haute' || p === 'high') return 'bg-orange-900/40 text-orange-300 border-orange-700/50'
  if (p === 'moyenne' || p === 'medium') return 'bg-yellow-900/40 text-yellow-300 border-yellow-700/50'
  return 'bg-muted text-muted-foreground border-border'
}

function priorityDotColor(priority: string): string {
  const p = (priority ?? '').toLowerCase()
  if (p === 'critique' || p === 'critical') return 'bg-red-500'
  if (p === 'haute' || p === 'high') return 'bg-orange-500'
  if (p === 'moyenne' || p === 'medium') return 'bg-yellow-500'
  return 'bg-muted-foreground'
}

function brandColor(brand: string): string {
  const b = (brand ?? '').toLowerCase()
  if (b === 'shell') return 'bg-yellow-900/30 text-yellow-300 border-yellow-700/40'
  if (b === 'afriquia') return 'bg-green-900/30 text-green-300 border-green-700/40'
  if (b === 'total') return 'bg-blue-900/30 text-blue-300 border-blue-700/40'
  if (b === 'winxo') return 'bg-purple-900/30 text-purple-300 border-purple-700/40'
  return 'bg-muted text-muted-foreground border-border'
}

function parseAgentResponse<T>(data: unknown): T | null {
  let parsed = data
  if (typeof data === 'string') {
    try { parsed = JSON.parse(data) } catch { return null }
  }
  if (parsed && typeof parsed === 'object' && 'result' in (parsed as Record<string, unknown>)) {
    const inner = (parsed as Record<string, unknown>).result
    if (inner && typeof inner === 'object') {
      parsed = inner
    }
  }
  return parsed as T
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

// ─── ERROR BOUNDARY ─────────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── MAIN PAGE ──────────────────────────────────────────────────────────────────

export default function Page() {
  // Navigation
  const [activeTab, setActiveTab] = useState<'dashboard' | 'events' | 'stations' | 'alerts' | 'chatbot'>('dashboard')
  const [sampleData, setSampleData] = useState(false)

  // Data
  const [events, setEvents] = useState<EventItem[]>([])
  const [stations, setStations] = useState<StationItem[]>(DEFAULT_STATIONS)
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [scraperSummary, setScraperSummary] = useState('')
  const [alertSummary, setAlertSummary] = useState('')
  const [alertMeta, setAlertMeta] = useState({ total_alerts: 0, critical_count: 0, high_count: 0, medium_count: 0, events_analyzed: 0, stations_analyzed: 0, analysis_date: '' })

  // Loading
  const [loadingEvents, setLoadingEvents] = useState(false)
  const [loadingAlerts, setLoadingAlerts] = useState(false)
  const [loadingChat, setLoadingChat] = useState(false)
  const [loadingSchedules, setLoadingSchedules] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Schedules
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [togglingSchedule, setTogglingSchedule] = useState<string | null>(null)
  const [triggeringSchedule, setTriggeringSchedule] = useState<string | null>(null)

  // UI
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [stationDialogOpen, setStationDialogOpen] = useState(false)
  const [editingStation, setEditingStation] = useState<StationItem | null>(null)
  const [stationForm, setStationForm] = useState<StationItem>({ id: '', name: '', brand: 'Shell', city: '', lat: 0, lng: 0, radius: 5, address: '' })
  const [chatInput, setChatInput] = useState('')
  const [eventFilterCity, setEventFilterCity] = useState('all')
  const [eventFilterType, setEventFilterType] = useState('all')
  const [alertFilterPriority, setAlertFilterPriority] = useState('all')
  const [alertFilterBrand, setAlertFilterBrand] = useState('all')
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Derived
  const displayEvents = sampleData && events.length === 0 ? SAMPLE_EVENTS : events
  const displayAlerts = sampleData && alerts.length === 0 ? SAMPLE_ALERTS : alerts

  const filteredEvents = useMemo(() => {
    return displayEvents.filter(e => {
      if (eventFilterCity !== 'all' && e.city !== eventFilterCity) return false
      if (eventFilterType !== 'all' && e.event_type !== eventFilterType) return false
      return true
    })
  }, [displayEvents, eventFilterCity, eventFilterType])

  const filteredAlerts = useMemo(() => {
    return displayAlerts.filter(a => {
      if (alertFilterPriority !== 'all' && a.priority !== alertFilterPriority) return false
      if (alertFilterBrand !== 'all' && a.station_brand !== alertFilterBrand) return false
      return true
    })
  }, [displayAlerts, alertFilterPriority, alertFilterBrand])

  const eventCities = useMemo(() => Array.from(new Set(displayEvents.map(e => e.city))), [displayEvents])
  const eventTypes = useMemo(() => Array.from(new Set(displayEvents.map(e => e.event_type))), [displayEvents])

  const scraperSchedule = useMemo(() => schedules.find(s => s.id === SCHEDULE_EVENT_SCRAPER), [schedules])
  const alertSchedule = useMemo(() => schedules.find(s => s.id === SCHEDULE_STATION_ALERT), [schedules])

  // ─── Effects ──────────────────────────────────────────────────────────────────
  useEffect(() => { loadSchedules() }, [])

  useEffect(() => {
    if (chatEndRef.current) chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  useEffect(() => {
    if (statusMessage) {
      const t = setTimeout(() => setStatusMessage(null), 6000)
      return () => clearTimeout(t)
    }
  }, [statusMessage])

  // ─── Handlers ─────────────────────────────────────────────────────────────────
  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true)
    const result = await listSchedules()
    if (result.success) {
      const relevant = result.schedules.filter(s => s.id === SCHEDULE_EVENT_SCRAPER || s.id === SCHEDULE_STATION_ALERT)
      setSchedules(relevant)
    }
    setLoadingSchedules(false)
  }, [])

  const handleToggleSchedule = useCallback(async (scheduleId: string, isActive: boolean) => {
    setTogglingSchedule(scheduleId)
    const result = isActive ? await pauseSchedule(scheduleId) : await resumeSchedule(scheduleId)
    if (result.success) {
      setStatusMessage({ type: 'success', text: isActive ? 'Planning mis en pause' : 'Planning active' })
    } else {
      setStatusMessage({ type: 'error', text: (result as { error?: string }).error ?? 'Erreur lors du changement de statut' })
    }
    await loadSchedules()
    setTogglingSchedule(null)
  }, [loadSchedules])

  const handleTriggerSchedule = useCallback(async (scheduleId: string) => {
    setTriggeringSchedule(scheduleId)
    const result = await triggerScheduleNow(scheduleId)
    if (result.success) {
      setStatusMessage({ type: 'success', text: 'Execution manuelle lancee' })
    } else {
      setStatusMessage({ type: 'error', text: (result as { error?: string }).error ?? 'Erreur lors du declenchement' })
    }
    setTriggeringSchedule(null)
  }, [])

  const handleScrapeEvents = useCallback(async () => {
    setLoadingEvents(true)
    setActiveAgentId(AGENT_EVENT_SCRAPER)
    setStatusMessage({ type: 'info', text: 'Recherche des evenements en cours...' })
    const result = await callAIAgent(
      'Recherche tous les evenements a venir au Maroc dans les 30 prochains jours. Inclus festivals, concerts, evenements sportifs, conferences, et expositions dans les principales villes: Casablanca, Rabat, Marrakech, Tanger, Fes, Agadir.',
      AGENT_EVENT_SCRAPER
    )
    if (result.success) {
      const data = parseAgentResponse<ScraperResponse>(result?.response?.result)
      if (data) {
        const evts = Array.isArray(data.events) ? data.events : []
        setEvents(evts)
        setScraperSummary(data.summary ?? '')
        setStatusMessage({ type: 'success', text: `${evts.length} evenement(s) trouve(s)` })
      } else {
        setStatusMessage({ type: 'error', text: 'Format de reponse inattendu du scraper' })
      }
    } else {
      setStatusMessage({ type: 'error', text: result.error ?? 'Erreur lors du scraping' })
    }
    setLoadingEvents(false)
    setActiveAgentId(null)
  }, [])

  const handleGenerateAlerts = useCallback(async () => {
    const eventsToAnalyze = displayEvents
    if (eventsToAnalyze.length === 0) {
      setStatusMessage({ type: 'error', text: 'Aucun evenement a analyser. Scraper les evenements d\'abord.' })
      return
    }
    setLoadingAlerts(true)
    setActiveAgentId(AGENT_STATION_ALERT)
    setStatusMessage({ type: 'info', text: 'Analyse des alertes en cours...' })
    const message = `Analyse les evenements et stations suivants. Identifie les stations dans un rayon de 5 km des evenements prevus dans les 3 prochains jours.

EVENEMENTS:
${JSON.stringify(eventsToAnalyze)}

STATIONS:
${JSON.stringify(stations)}

Genere les alertes avec priorite (critique <2km, haute 2-3.5km, moyenne 3.5-5km).`

    const result = await callAIAgent(message, AGENT_STATION_ALERT)
    if (result.success) {
      const data = parseAgentResponse<AlertResponse>(result?.response?.result)
      if (data) {
        const alts = Array.isArray(data.alerts) ? data.alerts : []
        setAlerts(alts)
        setAlertSummary(data.summary ?? '')
        setAlertMeta({
          total_alerts: data.total_alerts ?? alts.length,
          critical_count: data.critical_count ?? 0,
          high_count: data.high_count ?? 0,
          medium_count: data.medium_count ?? 0,
          events_analyzed: data.events_analyzed ?? 0,
          stations_analyzed: data.stations_analyzed ?? 0,
          analysis_date: data.analysis_date ?? '',
        })
        setStatusMessage({ type: 'success', text: `${alts.length} alerte(s) generee(s)` })
      } else {
        setStatusMessage({ type: 'error', text: 'Format de reponse inattendu' })
      }
    } else {
      setStatusMessage({ type: 'error', text: result.error ?? 'Erreur lors de la generation des alertes' })
    }
    setLoadingAlerts(false)
    setActiveAgentId(null)
  }, [displayEvents, stations])

  const handleChatSend = useCallback(async (message?: string) => {
    const msg = message ?? chatInput.trim()
    if (!msg) return
    setChatInput('')
    const userMsg: ChatMessage = { id: generateId(), role: 'user', content: msg, timestamp: new Date().toISOString() }
    setChatMessages(prev => [...prev, userMsg])
    setLoadingChat(true)
    setActiveAgentId(AGENT_EVENT_INQUIRY)

    const result = await callAIAgent(msg, AGENT_EVENT_INQUIRY)
    if (result.success) {
      const data = result?.response?.result
      let answer = ''
      let eventsMentioned: ChatMessage['events_mentioned'] = []
      let recs: string[] = []
      let followUp: string[] = []

      if (typeof data === 'object' && data !== null) {
        const parsed = parseAgentResponse<{ answer?: string; events_mentioned?: Array<{ event_name: string; date: string; city: string; event_type: string; relevance: string }>; recommendations?: string[]; follow_up_questions?: string[] }>(data)
        if (parsed?.answer) {
          answer = parsed.answer
          eventsMentioned = Array.isArray(parsed.events_mentioned) ? parsed.events_mentioned : []
          recs = Array.isArray(parsed.recommendations) ? parsed.recommendations : []
          followUp = Array.isArray(parsed.follow_up_questions) ? parsed.follow_up_questions : []
        } else {
          answer = extractText(result.response)
        }
      } else if (typeof data === 'string') {
        try {
          const jsonParsed = JSON.parse(data)
          answer = jsonParsed?.answer ?? data
          eventsMentioned = Array.isArray(jsonParsed?.events_mentioned) ? jsonParsed.events_mentioned : []
          recs = Array.isArray(jsonParsed?.recommendations) ? jsonParsed.recommendations : []
          followUp = Array.isArray(jsonParsed?.follow_up_questions) ? jsonParsed.follow_up_questions : []
        } catch {
          answer = data
        }
      } else {
        answer = extractText(result.response)
      }

      const assistantMsg: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: answer || 'Je n\'ai pas pu traiter votre demande.',
        events_mentioned: eventsMentioned,
        recommendations: recs,
        follow_up_questions: followUp,
        timestamp: new Date().toISOString(),
      }
      setChatMessages(prev => [...prev, assistantMsg])
    } else {
      const errorMsg: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: `Erreur: ${result.error ?? 'Impossible de traiter votre demande.'}`,
        timestamp: new Date().toISOString(),
      }
      setChatMessages(prev => [...prev, errorMsg])
    }
    setLoadingChat(false)
    setActiveAgentId(null)
  }, [chatInput])

  const openAddStation = useCallback(() => {
    setEditingStation(null)
    setStationForm({ id: '', name: '', brand: 'Shell', city: '', lat: 0, lng: 0, radius: 5, address: '' })
    setStationDialogOpen(true)
  }, [])

  const openEditStation = useCallback((station: StationItem) => {
    setEditingStation(station)
    setStationForm({ ...station })
    setStationDialogOpen(true)
  }, [])

  const handleSaveStation = useCallback(() => {
    if (!stationForm.name || !stationForm.city) {
      setStatusMessage({ type: 'error', text: 'Nom et ville sont obligatoires' })
      return
    }
    if (editingStation) {
      setStations(prev => prev.map(s => s.id === editingStation.id ? { ...stationForm, id: editingStation.id } : s))
      setStatusMessage({ type: 'success', text: 'Station mise a jour' })
    } else {
      setStations(prev => [...prev, { ...stationForm, id: generateId() }])
      setStatusMessage({ type: 'success', text: 'Station ajoutee' })
    }
    setStationDialogOpen(false)
  }, [stationForm, editingStation])

  const handleDeleteStation = useCallback((id: string) => {
    setStations(prev => prev.filter(s => s.id !== id))
    setStatusMessage({ type: 'success', text: 'Station supprimee' })
  }, [])

  const navItems = [
    { id: 'dashboard' as const, label: 'Dashboard', icon: FiGrid },
    { id: 'events' as const, label: 'Evenements', icon: FiCalendar },
    { id: 'stations' as const, label: 'Stations', icon: FiMapPin },
    { id: 'alerts' as const, label: 'Alertes', icon: FiBell },
    { id: 'chatbot' as const, label: 'Chatbot', icon: FiMessageCircle },
  ]

  // ═══════════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════════════════

  return (
    <ErrorBoundary>
      <TooltipProvider>
        <div className="flex h-screen bg-background text-foreground overflow-hidden">
          {/* ─── SIDEBAR ──────────────────────────────────────────────────── */}
          <aside className="w-60 flex-shrink-0 bg-card border-r border-border flex flex-col">
            {/* Logo */}
            <div className="p-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: 'hsl(36 60% 31%)' }}>
                  <BsFuelPump className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="font-serif text-lg font-bold tracking-wide" style={{ color: 'hsl(36 60% 55%)' }}>EventFuel</h1>
                  <p className="text-[10px] text-muted-foreground tracking-widest uppercase font-sans">Morocco</p>
                </div>
              </div>
            </div>

            {/* Nav */}
            <nav className="flex-1 p-2 space-y-0.5">
              {navItems.map(item => {
                const Icon = item.icon
                const isActive = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-sans transition-all duration-200',
                      isActive ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
                    )}
                  >
                    <Icon className="w-4 h-4" style={isActive ? { color: 'hsl(36 60% 55%)' } : {}} />
                    {item.label}
                    {item.id === 'alerts' && displayAlerts.length > 0 && (
                      <span className="ml-auto text-[10px] bg-red-900/50 text-red-300 px-1.5 py-0.5 rounded-full font-sans">{displayAlerts.length}</span>
                    )}
                  </button>
                )
              })}
            </nav>

            <Separator />

            {/* Schedules */}
            <div className="p-2.5 space-y-1.5">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans px-1 mb-1">Planifications</p>
              <div className="bg-secondary/40 rounded-lg p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-sans truncate">Scraper</span>
                  <div className="flex items-center gap-1">
                    {loadingSchedules ? <Skeleton className="w-8 h-4 rounded" /> : (
                      <>
                        <div className={cn('w-1.5 h-1.5 rounded-full', scraperSchedule?.is_active ? 'bg-green-500' : 'bg-orange-500')} />
                        <Switch
                          checked={scraperSchedule?.is_active ?? false}
                          onCheckedChange={() => { if (scraperSchedule) handleToggleSchedule(scraperSchedule.id, scraperSchedule.is_active) }}
                          disabled={togglingSchedule === SCHEDULE_EVENT_SCRAPER || !scraperSchedule}
                          className="scale-[0.65]"
                        />
                      </>
                    )}
                  </div>
                </div>
                <p className="text-[9px] text-muted-foreground font-sans">06:00 - Casablanca</p>
              </div>
              <div className="bg-secondary/40 rounded-lg p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-sans truncate">Alertes</span>
                  <div className="flex items-center gap-1">
                    {loadingSchedules ? <Skeleton className="w-8 h-4 rounded" /> : (
                      <>
                        <div className={cn('w-1.5 h-1.5 rounded-full', alertSchedule?.is_active ? 'bg-green-500' : 'bg-orange-500')} />
                        <Switch
                          checked={alertSchedule?.is_active ?? false}
                          onCheckedChange={() => { if (alertSchedule) handleToggleSchedule(alertSchedule.id, alertSchedule.is_active) }}
                          disabled={togglingSchedule === SCHEDULE_STATION_ALERT || !alertSchedule}
                          className="scale-[0.65]"
                        />
                      </>
                    )}
                  </div>
                </div>
                <p className="text-[9px] text-muted-foreground font-sans">07:00 - Casablanca</p>
              </div>
            </div>

            <Separator />

            {/* Sample Data */}
            <div className="p-2.5">
              <div className="flex items-center justify-between px-1">
                <Label className="text-[11px] font-sans text-muted-foreground">Sample Data</Label>
                <Switch checked={sampleData} onCheckedChange={setSampleData} className="scale-[0.65]" />
              </div>
            </div>

            <Separator />

            {/* Agent Status */}
            <div className="p-2.5">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans px-1 mb-1.5">Agents</p>
              <div className="space-y-1">
                {[
                  { id: AGENT_EVENT_SCRAPER, name: 'Scraper', model: 'Perplexity' },
                  { id: AGENT_STATION_ALERT, name: 'Alertes', model: 'GPT-4.1' },
                  { id: AGENT_EVENT_INQUIRY, name: 'Chatbot', model: 'GPT-4.1' },
                ].map(agent => (
                  <div key={agent.id} className="flex items-center gap-2 px-1">
                    <div className={cn('w-1.5 h-1.5 rounded-full', activeAgentId === agent.id ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30')} />
                    <span className="text-[10px] font-sans text-muted-foreground truncate">{agent.name}</span>
                    <span className="text-[9px] ml-auto text-muted-foreground/40 font-sans">{agent.model}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* ─── MAIN ─────────────────────────────────────────────────────── */}
          <main className="flex-1 flex flex-col overflow-hidden">
            {/* Status Banner */}
            {statusMessage && (
              <div className={cn(
                'px-4 py-2 text-sm font-sans flex items-center gap-2 flex-shrink-0',
                statusMessage.type === 'success' && 'bg-green-900/30 text-green-300 border-b border-green-800/30',
                statusMessage.type === 'error' && 'bg-red-900/30 text-red-300 border-b border-red-800/30',
                statusMessage.type === 'info' && 'bg-blue-900/30 text-blue-300 border-b border-blue-800/30'
              )}>
                {statusMessage.type === 'success' && <FiCheck className="w-4 h-4 flex-shrink-0" />}
                {statusMessage.type === 'error' && <FiAlertTriangle className="w-4 h-4 flex-shrink-0" />}
                {statusMessage.type === 'info' && <AiOutlineLoading3Quarters className="w-4 h-4 animate-spin flex-shrink-0" />}
                <span className="truncate">{statusMessage.text}</span>
                <button onClick={() => setStatusMessage(null)} className="ml-auto flex-shrink-0"><FiX className="w-3.5 h-3.5" /></button>
              </div>
            )}

            <ScrollArea className="flex-1">
              <div className="p-6">

                {/* ══════ DASHBOARD ═══════════════════════════════════════════ */}
                {activeTab === 'dashboard' && (
                  <div className="space-y-6 max-w-6xl">
                    <div>
                      <h2 className="font-serif text-2xl font-bold">Dashboard Principal</h2>
                      <p className="text-sm text-muted-foreground font-sans mt-1">Vue d'ensemble des evenements et alertes au Maroc</p>
                    </div>

                    {/* KPI */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-[10px] text-muted-foreground font-sans uppercase tracking-wider">Evenements</p>
                              <p className="text-3xl font-bold font-serif mt-1" style={{ color: 'hsl(36 60% 55%)' }}>{displayEvents.length}</p>
                              <p className="text-[11px] text-muted-foreground font-sans mt-1">{eventCities.length} villes couvertes</p>
                            </div>
                            <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-secondary">
                              <BsCalendarEvent className="w-5 h-5" style={{ color: 'hsl(36 60% 55%)' }} />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-[10px] text-muted-foreground font-sans uppercase tracking-wider">Alertes Actives</p>
                              <p className="text-3xl font-bold font-serif mt-1" style={{ color: 'hsl(36 60% 55%)' }}>{displayAlerts.length}</p>
                              <p className="text-[11px] text-muted-foreground font-sans mt-1">{displayAlerts.filter(a => { const p = (a.priority ?? '').toLowerCase(); return p === 'critique' || p === 'critical' }).length} critiques</p>
                            </div>
                            <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-secondary">
                              <FiAlertTriangle className="w-5 h-5" style={{ color: 'hsl(36 60% 55%)' }} />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-[10px] text-muted-foreground font-sans uppercase tracking-wider">Stations</p>
                              <p className="text-3xl font-bold font-serif mt-1" style={{ color: 'hsl(36 60% 55%)' }}>{stations.length}</p>
                              <p className="text-[11px] text-muted-foreground font-sans mt-1">{new Set(stations.map(s => s.brand)).size} marques</p>
                            </div>
                            <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-secondary">
                              <BsFuelPump className="w-5 h-5" style={{ color: 'hsl(36 60% 55%)' }} />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Alerts + Events */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Urgent Alerts */}
                      <Card className="bg-card border-border">
                        <CardHeader className="pb-2">
                          <CardTitle className="font-serif text-base flex items-center gap-2">
                            <FiAlertTriangle className="w-4 h-4" style={{ color: 'hsl(36 60% 55%)' }} />
                            Alertes Urgentes
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          {displayAlerts.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                              <FiBell className="w-8 h-8 mx-auto mb-2 opacity-20" />
                              <p className="text-sm font-sans">Aucune alerte urgente</p>
                              <p className="text-xs font-sans mt-1">Generez les alertes depuis l'onglet Alertes</p>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {displayAlerts.slice(0, 4).map((alert, idx) => (
                                <div key={alert.alert_id ?? idx} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-secondary/30 border border-border/50">
                                  <div className={cn('w-2 h-2 rounded-full mt-1.5 flex-shrink-0', priorityDotColor(alert.priority))} />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-sm font-semibold font-sans truncate">{alert.event_name ?? 'N/A'}</span>
                                      <Badge variant="outline" className={cn('text-[9px] px-1.5 py-0', priorityColor(alert.priority))}>{alert.priority ?? 'N/A'}</Badge>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground font-sans mt-0.5">{alert.station_name ?? ''} -- {alert.station_brand ?? ''}</p>
                                    <p className="text-[11px] font-sans mt-0.5" style={{ color: 'hsl(36 60% 55%)' }}>{alert.distance_km != null ? `${alert.distance_km} km` : 'N/A'}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>

                      {/* Upcoming Events */}
                      <Card className="bg-card border-border">
                        <CardHeader className="pb-2">
                          <CardTitle className="font-serif text-base flex items-center gap-2">
                            <BsCalendarEvent className="w-4 h-4" style={{ color: 'hsl(36 60% 55%)' }} />
                            Evenements a Venir
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          {displayEvents.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                              <FiCalendar className="w-8 h-8 mx-auto mb-2 opacity-20" />
                              <p className="text-sm font-sans">Aucun evenement</p>
                              <p className="text-xs font-sans mt-1">Lancez le scraper depuis l'onglet Evenements</p>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {displayEvents.slice(0, 5).map((event, idx) => (
                                <div key={idx} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-secondary/30 border border-border/50">
                                  <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-secondary flex-shrink-0">
                                    <FiCalendar className="w-4 h-4" style={{ color: 'hsl(36 60% 55%)' }} />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold font-sans truncate">{event.event_name ?? 'N/A'}</p>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <span className="text-[11px] text-muted-foreground font-sans">{event.date ?? 'N/A'}</span>
                                      <span className="text-[11px] text-muted-foreground">--</span>
                                      <span className="text-[11px] font-sans" style={{ color: 'hsl(36 60% 55%)' }}>{event.city ?? 'N/A'}</span>
                                    </div>
                                    <div className="flex items-center gap-2 mt-0.5">
                                      <Badge variant="outline" className="text-[9px] border-border">{event.event_type ?? 'N/A'}</Badge>
                                      <span className="text-[9px] text-muted-foreground font-sans flex items-center gap-0.5"><BsPeople className="w-2.5 h-2.5" />{event.estimated_capacity ?? 'N/A'}</span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </div>

                    {/* Schedule Management */}
                    <Card className="bg-card border-border">
                      <CardHeader className="pb-2">
                        <CardTitle className="font-serif text-base flex items-center gap-2">
                          <FiClock className="w-4 h-4" style={{ color: 'hsl(36 60% 55%)' }} />
                          Planifications Automatiques
                        </CardTitle>
                        <CardDescription className="font-sans text-xs">Taches planifiees pour le scraping et les alertes</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Scraper Schedule */}
                          <div className="p-4 rounded-lg bg-secondary/30 border border-border/50 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <FiSearch className="w-4 h-4" style={{ color: 'hsl(36 60% 55%)' }} />
                                <span className="text-sm font-semibold font-sans">Event Scraper</span>
                              </div>
                              {loadingSchedules ? <Skeleton className="w-14 h-5 rounded" /> : (
                                <Badge variant="outline" className={cn('text-[10px]', scraperSchedule?.is_active ? 'border-green-700/50 text-green-400 bg-green-900/20' : 'border-orange-700/50 text-orange-400 bg-orange-900/20')}>
                                  {scraperSchedule?.is_active ? 'Actif' : 'En pause'}
                                </Badge>
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <p className="text-xs text-muted-foreground font-sans">Frequence: {scraperSchedule?.cron_expression ? cronToHuman(scraperSchedule.cron_expression) : 'Tous les jours a 06:00'}</p>
                              <p className="text-xs text-muted-foreground font-sans">Fuseau: Africa/Casablanca</p>
                              {scraperSchedule?.last_run_at && <p className="text-xs text-muted-foreground font-sans">Derniere: {scraperSchedule.last_run_at}</p>}
                              {scraperSchedule?.next_run_time && <p className="text-xs text-muted-foreground font-sans">Prochaine: {scraperSchedule.next_run_time}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={scraperSchedule?.is_active ?? false}
                                onCheckedChange={() => { if (scraperSchedule) handleToggleSchedule(scraperSchedule.id, scraperSchedule.is_active) }}
                                disabled={togglingSchedule === SCHEDULE_EVENT_SCRAPER || !scraperSchedule}
                              />
                              <Button variant="outline" size="sm" className="text-xs font-sans" onClick={() => handleTriggerSchedule(SCHEDULE_EVENT_SCRAPER)} disabled={triggeringSchedule === SCHEDULE_EVENT_SCRAPER}>
                                {triggeringSchedule === SCHEDULE_EVENT_SCRAPER ? <AiOutlineLoading3Quarters className="w-3 h-3 animate-spin mr-1" /> : <FiPlay className="w-3 h-3 mr-1" />}
                                Lancer
                              </Button>
                            </div>
                          </div>
                          {/* Alert Schedule */}
                          <div className="p-4 rounded-lg bg-secondary/30 border border-border/50 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <FiBell className="w-4 h-4" style={{ color: 'hsl(36 60% 55%)' }} />
                                <span className="text-sm font-semibold font-sans">Station Alert</span>
                              </div>
                              {loadingSchedules ? <Skeleton className="w-14 h-5 rounded" /> : (
                                <Badge variant="outline" className={cn('text-[10px]', alertSchedule?.is_active ? 'border-green-700/50 text-green-400 bg-green-900/20' : 'border-orange-700/50 text-orange-400 bg-orange-900/20')}>
                                  {alertSchedule?.is_active ? 'Actif' : 'En pause'}
                                </Badge>
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <p className="text-xs text-muted-foreground font-sans">Frequence: {alertSchedule?.cron_expression ? cronToHuman(alertSchedule.cron_expression) : 'Tous les jours a 07:00'}</p>
                              <p className="text-xs text-muted-foreground font-sans">Fuseau: Africa/Casablanca</p>
                              {alertSchedule?.last_run_at && <p className="text-xs text-muted-foreground font-sans">Derniere: {alertSchedule.last_run_at}</p>}
                              {alertSchedule?.next_run_time && <p className="text-xs text-muted-foreground font-sans">Prochaine: {alertSchedule.next_run_time}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={alertSchedule?.is_active ?? false}
                                onCheckedChange={() => { if (alertSchedule) handleToggleSchedule(alertSchedule.id, alertSchedule.is_active) }}
                                disabled={togglingSchedule === SCHEDULE_STATION_ALERT || !alertSchedule}
                              />
                              <Button variant="outline" size="sm" className="text-xs font-sans" onClick={() => handleTriggerSchedule(SCHEDULE_STATION_ALERT)} disabled={triggeringSchedule === SCHEDULE_STATION_ALERT}>
                                {triggeringSchedule === SCHEDULE_STATION_ALERT ? <AiOutlineLoading3Quarters className="w-3 h-3 animate-spin mr-1" /> : <FiPlay className="w-3 h-3 mr-1" />}
                                Lancer
                              </Button>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* ══════ EVENTS ══════════════════════════════════════════════ */}
                {activeTab === 'events' && (
                  <div className="space-y-6 max-w-6xl">
                    <div className="flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h2 className="font-serif text-2xl font-bold">Gestion des Evenements</h2>
                        <p className="text-sm text-muted-foreground font-sans mt-1">Explorez et filtrez les evenements au Maroc</p>
                      </div>
                      <Button onClick={handleScrapeEvents} disabled={loadingEvents} className="font-sans" style={{ background: 'hsl(36 60% 31%)', color: 'white' }}>
                        {loadingEvents ? <AiOutlineLoading3Quarters className="w-4 h-4 animate-spin mr-2" /> : <FiSearch className="w-4 h-4 mr-2" />}
                        Scraper les Evenements
                      </Button>
                    </div>

                    {scraperSummary && (
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-2">
                            <FiInfo className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                            <div className="font-sans text-sm">{renderMarkdown(scraperSummary)}</div>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Filters */}
                    <div className="flex items-center gap-3 flex-wrap">
                      <Select value={eventFilterCity} onValueChange={setEventFilterCity}>
                        <SelectTrigger className="w-40 font-sans text-sm"><SelectValue placeholder="Toutes les villes" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Toutes les villes</SelectItem>
                          {eventCities.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Select value={eventFilterType} onValueChange={setEventFilterType}>
                        <SelectTrigger className="w-40 font-sans text-sm"><SelectValue placeholder="Tous les types" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Tous les types</SelectItem>
                          {eventTypes.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      {(eventFilterCity !== 'all' || eventFilterType !== 'all') && (
                        <Button variant="ghost" size="sm" className="font-sans text-xs" onClick={() => { setEventFilterCity('all'); setEventFilterType('all') }}>
                          <FiX className="w-3 h-3 mr-1" /> Reinitialiser
                        </Button>
                      )}
                      <span className="text-xs text-muted-foreground font-sans ml-auto">{filteredEvents.length} evenement(s)</span>
                    </div>

                    {loadingEvents && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[1, 2, 3].map(i => (
                          <Card key={i} className="bg-card border-border">
                            <CardContent className="p-4 space-y-3">
                              <Skeleton className="h-4 w-20" />
                              <Skeleton className="h-5 w-3/4" />
                              <Skeleton className="h-4 w-1/2" />
                              <Skeleton className="h-4 w-2/3" />
                              <Skeleton className="h-10 w-full" />
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}

                    {!loadingEvents && filteredEvents.length === 0 && (
                      <div className="text-center py-16 text-muted-foreground">
                        <FiCalendar className="w-12 h-12 mx-auto mb-3 opacity-20" />
                        <p className="text-base font-sans">Aucun evenement trouve</p>
                        <p className="text-sm font-sans mt-1">Cliquez sur "Scraper les Evenements" pour lancer la recherche</p>
                      </div>
                    )}

                    {!loadingEvents && filteredEvents.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredEvents.map((event, idx) => (
                          <Card key={idx} className="bg-card border-border hover:border-border/80 transition-all duration-200 cursor-pointer group" onClick={() => { setSelectedEvent(event); setSheetOpen(true) }}>
                            <CardContent className="p-4 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <Badge variant="outline" className="text-[10px] font-sans border-border">{event.event_type ?? 'N/A'}</Badge>
                                <FiChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                              </div>
                              <h3 className="font-serif font-semibold text-sm leading-tight">{event.event_name ?? 'N/A'}</h3>
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-sans">
                                  <FiCalendar className="w-3 h-3 flex-shrink-0" />
                                  <span>{event.date ?? 'N/A'} - {event.time ?? 'N/A'}</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-xs font-sans" style={{ color: 'hsl(36 60% 55%)' }}>
                                  <BsGeoAlt className="w-3 h-3 flex-shrink-0" />
                                  <span className="truncate">{event.city ?? 'N/A'} - {event.venue ?? 'N/A'}</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-sans">
                                  <BsPeople className="w-3 h-3 flex-shrink-0" />
                                  <span>{event.estimated_capacity != null ? event.estimated_capacity.toLocaleString() : 'N/A'} personnes</span>
                                </div>
                              </div>
                              <p className="text-xs text-muted-foreground font-sans line-clamp-2">{event.description ?? ''}</p>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}

                    {/* Event Detail Sheet */}
                    <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                      <SheetContent className="bg-card border-border overflow-y-auto">
                        <SheetHeader>
                          <SheetTitle className="font-serif text-lg">{selectedEvent?.event_name ?? 'Detail Evenement'}</SheetTitle>
                        </SheetHeader>
                        {selectedEvent && (
                          <div className="mt-6 space-y-4 font-sans">
                            <div className="grid grid-cols-2 gap-4">
                              <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Type</Label><p className="text-sm mt-0.5">{selectedEvent.event_type ?? 'N/A'}</p></div>
                              <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Date</Label><p className="text-sm mt-0.5">{selectedEvent.date ?? 'N/A'} - {selectedEvent.time ?? 'N/A'}</p></div>
                              <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Ville</Label><p className="text-sm mt-0.5">{selectedEvent.city ?? 'N/A'}</p></div>
                              <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Lieu</Label><p className="text-sm mt-0.5">{selectedEvent.venue ?? 'N/A'}</p></div>
                              <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Capacite</Label><p className="text-sm mt-0.5">{selectedEvent.estimated_capacity != null ? selectedEvent.estimated_capacity.toLocaleString() : 'N/A'}</p></div>
                              <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Source</Label><p className="text-sm mt-0.5">{selectedEvent.source ?? 'N/A'}</p></div>
                            </div>
                            <Separator />
                            <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Coordonnees GPS</Label><p className="text-sm mt-0.5">{selectedEvent.latitude ?? 'N/A'}, {selectedEvent.longitude ?? 'N/A'}</p></div>
                            <Separator />
                            <div><Label className="text-[10px] text-muted-foreground uppercase tracking-wider">Description</Label><div className="mt-1">{renderMarkdown(selectedEvent.description ?? '')}</div></div>
                            <Separator />
                            <div>
                              <Label className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2 block">Stations a proximite</Label>
                              {stations.filter(s => s.city === selectedEvent.city).length === 0 ? (
                                <p className="text-xs text-muted-foreground">Aucune station dans cette ville</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {stations.filter(s => s.city === selectedEvent.city).map(s => (
                                    <div key={s.id} className="flex items-center gap-2 p-2 rounded bg-secondary/30 text-xs">
                                      <BsFuelPump className="w-3 h-3 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                                      <span className="truncate">{s.name}</span>
                                      <Badge variant="outline" className={cn('text-[9px] ml-auto', brandColor(s.brand))}>{s.brand}</Badge>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </SheetContent>
                    </Sheet>
                  </div>
                )}

                {/* ══════ STATIONS ════════════════════════════════════════════ */}
                {activeTab === 'stations' && (
                  <div className="space-y-6 max-w-6xl">
                    <div className="flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h2 className="font-serif text-2xl font-bold">Gestion des Stations</h2>
                        <p className="text-sm text-muted-foreground font-sans mt-1">{stations.length} stations enregistrees</p>
                      </div>
                      <Button onClick={openAddStation} className="font-sans" style={{ background: 'hsl(36 60% 31%)', color: 'white' }}>
                        <FiPlus className="w-4 h-4 mr-2" />
                        Ajouter Station
                      </Button>
                    </div>

                    <Card className="bg-card border-border overflow-hidden">
                      <CardContent className="p-0">
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-border hover:bg-transparent">
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Nom</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Marque</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Ville</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Lat</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Lng</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Rayon</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground">Alertes</TableHead>
                                <TableHead className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground text-right">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {stations.map(station => {
                                const stationAlertCount = displayAlerts.filter(a => a.station_name === station.name).length
                                return (
                                  <TableRow key={station.id} className="border-border">
                                    <TableCell className="font-sans text-sm font-medium">{station.name}</TableCell>
                                    <TableCell><Badge variant="outline" className={cn('text-[10px] font-sans', brandColor(station.brand))}>{station.brand}</Badge></TableCell>
                                    <TableCell className="font-sans text-sm text-muted-foreground">{station.city}</TableCell>
                                    <TableCell className="font-sans text-xs text-muted-foreground">{station.lat}</TableCell>
                                    <TableCell className="font-sans text-xs text-muted-foreground">{station.lng}</TableCell>
                                    <TableCell className="font-sans text-sm">{station.radius} km</TableCell>
                                    <TableCell>
                                      {stationAlertCount > 0 ? (
                                        <Badge variant="outline" className="text-[10px] font-sans bg-red-900/20 text-red-300 border-red-700/40">{stationAlertCount}</Badge>
                                      ) : (
                                        <span className="text-xs text-muted-foreground font-sans">0</span>
                                      )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <div className="flex items-center justify-end gap-1">
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEditStation(station)}>
                                              <FiEdit className="w-3.5 h-3.5" />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent><p className="text-xs font-sans">Modifier</p></TooltipContent>
                                        </Tooltip>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => handleDeleteStation(station.id)}>
                                              <FiTrash2 className="w-3.5 h-3.5" />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent><p className="text-xs font-sans">Supprimer</p></TooltipContent>
                                        </Tooltip>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Station Dialog */}
                    <Dialog open={stationDialogOpen} onOpenChange={setStationDialogOpen}>
                      <DialogContent className="bg-card border-border">
                        <DialogHeader>
                          <DialogTitle className="font-serif">{editingStation ? 'Modifier la Station' : 'Ajouter une Station'}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 py-4 font-sans">
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <Label className="text-xs">Nom *</Label>
                              <Input value={stationForm.name} onChange={e => setStationForm(prev => ({ ...prev, name: e.target.value }))} placeholder="Shell Ain Diab" />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">Marque *</Label>
                              <Select value={stationForm.brand} onValueChange={v => setStationForm(prev => ({ ...prev, brand: v }))}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Shell">Shell</SelectItem>
                                  <SelectItem value="Afriquia">Afriquia</SelectItem>
                                  <SelectItem value="Total">Total</SelectItem>
                                  <SelectItem value="Winxo">Winxo</SelectItem>
                                  <SelectItem value="Other">Autre</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <Label className="text-xs">Ville *</Label>
                              <Input value={stationForm.city} onChange={e => setStationForm(prev => ({ ...prev, city: e.target.value }))} placeholder="Casablanca" />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">Adresse</Label>
                              <Input value={stationForm.address} onChange={e => setStationForm(prev => ({ ...prev, address: e.target.value }))} placeholder="Bd de la Corniche" />
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                              <Label className="text-xs">Latitude</Label>
                              <Input type="number" step="0.0001" value={stationForm.lat} onChange={e => setStationForm(prev => ({ ...prev, lat: parseFloat(e.target.value) || 0 }))} />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">Longitude</Label>
                              <Input type="number" step="0.0001" value={stationForm.lng} onChange={e => setStationForm(prev => ({ ...prev, lng: parseFloat(e.target.value) || 0 }))} />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">Rayon (km)</Label>
                              <Input type="number" value={stationForm.radius} onChange={e => setStationForm(prev => ({ ...prev, radius: parseFloat(e.target.value) || 5 }))} />
                            </div>
                          </div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" className="font-sans" onClick={() => setStationDialogOpen(false)}>Annuler</Button>
                          <Button className="font-sans" style={{ background: 'hsl(36 60% 31%)', color: 'white' }} onClick={handleSaveStation}>
                            {editingStation ? 'Mettre a jour' : 'Ajouter'}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                )}

                {/* ══════ ALERTS ══════════════════════════════════════════════ */}
                {activeTab === 'alerts' && (
                  <div className="space-y-6 max-w-6xl">
                    <div className="flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h2 className="font-serif text-2xl font-bold">Centre d'Alertes</h2>
                        <p className="text-sm text-muted-foreground font-sans mt-1">Alertes de proximite evenements-stations</p>
                      </div>
                      <Button onClick={handleGenerateAlerts} disabled={loadingAlerts} className="font-sans" style={{ background: 'hsl(36 60% 31%)', color: 'white' }}>
                        {loadingAlerts ? <AiOutlineLoading3Quarters className="w-4 h-4 animate-spin mr-2" /> : <FiAlertTriangle className="w-4 h-4 mr-2" />}
                        Generer les Alertes
                      </Button>
                    </div>

                    {/* Alert Meta Stats */}
                    {(alertMeta.total_alerts > 0 || alertSummary) && (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800/30">
                          <p className="text-[9px] uppercase tracking-widest text-red-400 font-sans">Critiques</p>
                          <p className="text-2xl font-bold font-serif text-red-300">{alertMeta.critical_count}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-orange-900/20 border border-orange-800/30">
                          <p className="text-[9px] uppercase tracking-widest text-orange-400 font-sans">Hautes</p>
                          <p className="text-2xl font-bold font-serif text-orange-300">{alertMeta.high_count}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-yellow-900/20 border border-yellow-800/30">
                          <p className="text-[9px] uppercase tracking-widest text-yellow-400 font-sans">Moyennes</p>
                          <p className="text-2xl font-bold font-serif text-yellow-300">{alertMeta.medium_count}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-secondary/50 border border-border">
                          <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-sans">Total</p>
                          <p className="text-2xl font-bold font-serif">{alertMeta.total_alerts}</p>
                        </div>
                      </div>
                    )}

                    {alertSummary && (
                      <Card className="bg-card border-border">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-2">
                            <FiInfo className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                            <div className="font-sans text-sm">{renderMarkdown(alertSummary)}</div>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Alert Filters */}
                    <div className="flex items-center gap-3 flex-wrap">
                      <Select value={alertFilterPriority} onValueChange={setAlertFilterPriority}>
                        <SelectTrigger className="w-40 font-sans text-sm"><SelectValue placeholder="Toutes priorites" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Toutes priorites</SelectItem>
                          <SelectItem value="critique">Critique</SelectItem>
                          <SelectItem value="haute">Haute</SelectItem>
                          <SelectItem value="moyenne">Moyenne</SelectItem>
                        </SelectContent>
                      </Select>
                      <Select value={alertFilterBrand} onValueChange={setAlertFilterBrand}>
                        <SelectTrigger className="w-40 font-sans text-sm"><SelectValue placeholder="Toutes marques" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Toutes marques</SelectItem>
                          <SelectItem value="Shell">Shell</SelectItem>
                          <SelectItem value="Afriquia">Afriquia</SelectItem>
                          <SelectItem value="Total">Total</SelectItem>
                          <SelectItem value="Winxo">Winxo</SelectItem>
                        </SelectContent>
                      </Select>
                      {(alertFilterPriority !== 'all' || alertFilterBrand !== 'all') && (
                        <Button variant="ghost" size="sm" className="font-sans text-xs" onClick={() => { setAlertFilterPriority('all'); setAlertFilterBrand('all') }}>
                          <FiX className="w-3 h-3 mr-1" /> Reinitialiser
                        </Button>
                      )}
                      <span className="text-xs text-muted-foreground font-sans ml-auto">{filteredAlerts.length} alerte(s)</span>
                    </div>

                    {loadingAlerts && (
                      <div className="space-y-3">
                        {[1, 2, 3].map(i => (
                          <Card key={i} className="bg-card border-border">
                            <CardContent className="p-4 space-y-3">
                              <Skeleton className="h-5 w-2/3" />
                              <Skeleton className="h-4 w-1/2" />
                              <Skeleton className="h-16 w-full" />
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}

                    {!loadingAlerts && filteredAlerts.length === 0 && (
                      <div className="text-center py-16 text-muted-foreground">
                        <FiBell className="w-12 h-12 mx-auto mb-3 opacity-20" />
                        <p className="text-base font-sans">Aucune alerte</p>
                        <p className="text-sm font-sans mt-1">Cliquez sur "Generer les Alertes" apres avoir scrape des evenements</p>
                      </div>
                    )}

                    {!loadingAlerts && filteredAlerts.length > 0 && (
                      <div className="space-y-3">
                        {filteredAlerts.map((alert, idx) => (
                          <Card key={alert.alert_id ?? idx} className="bg-card border-border">
                            <CardContent className="p-4">
                              <div className="flex items-start gap-3">
                                <div className={cn('w-3 h-3 rounded-full mt-1.5 flex-shrink-0', priorityDotColor(alert.priority))} />
                                <div className="flex-1 min-w-0 space-y-2.5">
                                  <div className="flex items-start justify-between flex-wrap gap-2">
                                    <div>
                                      <h3 className="font-serif font-semibold text-base">{alert.event_name ?? 'N/A'}</h3>
                                      <p className="text-xs text-muted-foreground font-sans mt-0.5">{alert.event_date ?? 'N/A'} -- {alert.event_type ?? 'N/A'} -- {alert.event_city ?? 'N/A'}</p>
                                    </div>
                                    <Badge variant="outline" className={cn('text-xs font-sans', priorityColor(alert.priority))}>{alert.priority ?? 'N/A'}</Badge>
                                  </div>

                                  <div className="flex items-center gap-4 flex-wrap">
                                    <div className="flex items-center gap-1.5">
                                      <BsFuelPump className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                                      <span className="text-sm font-sans">{alert.station_name ?? 'N/A'}</span>
                                      <Badge variant="outline" className={cn('text-[10px]', brandColor(alert.station_brand))}>{alert.station_brand ?? 'N/A'}</Badge>
                                    </div>
                                    <div className="flex items-center gap-1 text-sm font-sans" style={{ color: 'hsl(36 60% 55%)' }}>
                                      <BsGeoAlt className="w-3 h-3" />
                                      {alert.distance_km != null ? `${alert.distance_km} km` : 'N/A'}
                                    </div>
                                    <div className="flex items-center gap-1 text-xs text-muted-foreground font-sans">
                                      <BsPeople className="w-3 h-3" />
                                      {alert.estimated_capacity != null ? alert.estimated_capacity.toLocaleString() : 'N/A'} pers.
                                    </div>
                                  </div>

                                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground font-sans">
                                    <BsGeoAlt className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                    <span>{alert.event_venue ?? 'N/A'}</span>
                                  </div>

                                  {Array.isArray(alert.recommendations) && alert.recommendations.length > 0 && (
                                    <div className="bg-secondary/30 rounded-lg p-3 space-y-1.5">
                                      <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-sans">Recommandations</p>
                                      {alert.recommendations.map((rec, rIdx) => (
                                        <div key={rIdx} className="flex items-start gap-1.5 text-xs font-sans">
                                          <FiChevronRight className="w-3 h-3 mt-0.5 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                                          <span>{rec}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ══════ CHATBOT ═════════════════════════════════════════════ */}
                {activeTab === 'chatbot' && (
                  <div className="flex flex-col h-[calc(100vh-3rem)] max-w-4xl">
                    <div className="flex-shrink-0 mb-4">
                      <h2 className="font-serif text-2xl font-bold">Chatbot Evenementiel</h2>
                      <p className="text-sm text-muted-foreground font-sans mt-1">Posez vos questions sur les evenements au Maroc</p>
                    </div>

                    {/* Quick Actions */}
                    <div className="flex-shrink-0 flex items-center gap-2 flex-wrap mb-4">
                      {[
                        'Evenements cette semaine au Maroc',
                        'Alertes pour les stations Shell',
                        'Prochains grands evenements a Casablanca',
                      ].map((q, idx) => (
                        <Button key={idx} variant="outline" size="sm" className="font-sans text-xs border-border hover:bg-secondary" onClick={() => handleChatSend(q)} disabled={loadingChat}>
                          {q}
                        </Button>
                      ))}
                    </div>

                    {/* Chat Card */}
                    <Card className="bg-card border-border flex-1 flex flex-col overflow-hidden min-h-0">
                      <ScrollArea className="flex-1 p-4">
                        {chatMessages.length === 0 && (
                          <div className="text-center py-16 text-muted-foreground">
                            <FiMessageCircle className="w-12 h-12 mx-auto mb-3 opacity-20" />
                            <p className="text-base font-sans">Bienvenue dans le chatbot EventFuel</p>
                            <p className="text-sm font-sans mt-1">Posez une question ou utilisez les raccourcis ci-dessus</p>
                          </div>
                        )}
                        <div className="space-y-4">
                          {chatMessages.map(msg => (
                            <div key={msg.id} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                              <div className={cn(
                                'max-w-[80%] rounded-xl p-3 font-sans text-sm',
                                msg.role === 'user' ? 'bg-secondary text-foreground rounded-br-sm' : 'bg-card border border-border rounded-bl-sm'
                              )}>
                                {msg.role === 'assistant' ? (
                                  <div className="space-y-3">
                                    {renderMarkdown(msg.content)}

                                    {Array.isArray(msg.events_mentioned) && msg.events_mentioned.length > 0 && (
                                      <div className="space-y-1.5 mt-3">
                                        <p className="text-[9px] uppercase tracking-widest text-muted-foreground">Evenements mentionnes</p>
                                        {msg.events_mentioned.map((ev, eIdx) => (
                                          <div key={eIdx} className="bg-secondary/30 rounded-lg p-2 flex items-center gap-2">
                                            <FiCalendar className="w-3 h-3 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                                            <div className="flex-1 min-w-0">
                                              <p className="text-xs font-semibold truncate">{ev.event_name ?? 'N/A'}</p>
                                              <p className="text-[10px] text-muted-foreground">{ev.date ?? ''} - {ev.city ?? ''} ({ev.event_type ?? ''})</p>
                                            </div>
                                            {ev.relevance && <Badge variant="outline" className="text-[8px] border-border">{ev.relevance}</Badge>}
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {Array.isArray(msg.recommendations) && msg.recommendations.length > 0 && (
                                      <div className="space-y-1 mt-3">
                                        <p className="text-[9px] uppercase tracking-widest text-muted-foreground">Recommandations</p>
                                        {msg.recommendations.map((rec, rIdx) => (
                                          <div key={rIdx} className="flex items-start gap-1.5 text-xs">
                                            <FiChevronRight className="w-3 h-3 mt-0.5 flex-shrink-0" style={{ color: 'hsl(36 60% 55%)' }} />
                                            <span>{rec}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {Array.isArray(msg.follow_up_questions) && msg.follow_up_questions.length > 0 && (
                                      <div className="flex flex-wrap gap-1 mt-3">
                                        {msg.follow_up_questions.map((fq, fIdx) => (
                                          <Button key={fIdx} variant="outline" size="sm" className="text-[10px] font-sans h-6 px-2 border-border" onClick={() => handleChatSend(fq)} disabled={loadingChat}>
                                            {fq}
                                          </Button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span>{msg.content}</span>
                                )}
                              </div>
                            </div>
                          ))}
                          {loadingChat && (
                            <div className="flex justify-start">
                              <div className="bg-card border border-border rounded-xl rounded-bl-sm p-3 max-w-[80%]">
                                <div className="flex items-center gap-2">
                                  <AiOutlineLoading3Quarters className="w-4 h-4 animate-spin" style={{ color: 'hsl(36 60% 55%)' }} />
                                  <span className="text-xs text-muted-foreground font-sans">Analyse en cours...</span>
                                </div>
                              </div>
                            </div>
                          )}
                          <div ref={chatEndRef} />
                        </div>
                      </ScrollArea>

                      {/* Chat Input */}
                      <div className="flex-shrink-0 border-t border-border p-3">
                        <div className="flex items-center gap-2">
                          <Input
                            placeholder="Posez votre question..."
                            className="font-sans text-sm flex-1"
                            value={chatInput}
                            onChange={e => setChatInput(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSend() } }}
                            disabled={loadingChat}
                          />
                          <Button onClick={() => handleChatSend()} disabled={loadingChat || !chatInput.trim()} size="sm" style={{ background: 'hsl(36 60% 31%)', color: 'white' }}>
                            <FiSend className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </div>
                )}

              </div>
            </ScrollArea>
          </main>
        </div>
      </TooltipProvider>
    </ErrorBoundary>
  )
}
