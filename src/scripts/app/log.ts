import { el } from './dom'
import { subscribe } from './store'
import type { LogEntry, Snapshot } from './types'

const ALL_INSTANCES = 'all'
const MAX_LOG_ENTRIES = 2000
const MAX_LOG_LINES = 500

let entries: LogEntry[] = []
let instanceFilter: number | null = null
let optionKey: string | null = null
let filterNode: HTMLSelectElement | null = null

function entryInstance(entry: LogEntry): number | null {
  if (typeof entry.instance === 'number') return entry.instance
  // Older services only tag worker lines through the "[i]" prefix.
  const match = /^\[(\d+)\]/.exec(entry.message)
  return match ? Number(match[1]) : null
}

function matchesFilter(entry: LogEntry): boolean {
  return instanceFilter === null || entryInstance(entry) === instanceFilter
}

function displayMessage(entry: LogEntry): string {
  if (instanceFilter === null) return entry.message
  const prefix = `[${instanceFilter}] `
  return entry.message.startsWith(prefix) ? entry.message.slice(prefix.length) : entry.message
}

function createLine(entry: LogEntry): HTMLDivElement {
  const line = document.createElement('div')
  line.className = 'app-log-line'

  const time = document.createElement('span')
  time.className = 'app-log-time'
  time.textContent = new Date(entry.time * 1000).toLocaleTimeString('en-GB', { hour12: false })

  const level = document.createElement('span')
  level.className = 'app-log-level'
  level.textContent = entry.level.toUpperCase()

  const message = document.createElement('span')
  message.textContent = ` ${displayMessage(entry)}`

  line.append(time, document.createTextNode(' '), level, message)
  return line
}

function createEmptyState(): HTMLParagraphElement {
  const empty = document.createElement('p')
  empty.className = 'app-log-empty'
  empty.textContent = instanceFilter === null ? 'No log entries yet.' : 'No log entries for this instance yet.'
  return empty
}

function render(scrollToBottom = false): void {
  const logNode = el('log')
  const atBottom = scrollToBottom || logNode.scrollTop + logNode.clientHeight >= logNode.scrollHeight - 32
  const visible = entries.filter(matchesFilter).slice(-MAX_LOG_LINES)
  const fragment = document.createDocumentFragment()

  for (const entry of visible) fragment.append(createLine(entry))
  if (visible.length === 0) fragment.append(createEmptyState())

  logNode.replaceChildren(fragment)
  if (atBottom) logNode.scrollTop = logNode.scrollHeight
}

export function appendLog(entry: LogEntry): void {
  entries.push(entry)
  if (entries.length > MAX_LOG_ENTRIES) entries.splice(0, entries.length - MAX_LOG_ENTRIES)
  if (!matchesFilter(entry)) return

  const logNode = el('log')
  const atBottom = logNode.scrollTop + logNode.clientHeight >= logNode.scrollHeight - 32

  logNode.querySelector('.app-log-empty')?.remove()
  logNode.append(createLine(entry))
  while (logNode.childElementCount > MAX_LOG_LINES) logNode.firstElementChild?.remove()
  if (atBottom) logNode.scrollTop = logNode.scrollHeight
}

export function replaceLog(next: LogEntry[]): void {
  entries = next.slice(-MAX_LOG_ENTRIES)
  render(true)
}

export function scrollLogToBottom(): void {
  const node = el('log')
  node.scrollTop = node.scrollHeight
}

function syncFilterOptions(snapshot: Snapshot): void {
  const key = snapshot.instances.map((instance) => `${instance.index}:${instance.name}`).join('\n')
  if (key === optionKey) return
  optionKey = key

  if (!filterNode) return
  const valid = instanceFilter !== null && snapshot.instances.some((instance) => instance.index === instanceFilter)
  const selected = valid ? String(instanceFilter) : ALL_INSTANCES
  const options = [new Option('All logs', ALL_INSTANCES)]
  for (const instance of snapshot.instances) options.push(new Option(instance.name, String(instance.index)))

  filterNode.replaceChildren(...options)
  filterNode.value = selected
  if (selected === ALL_INSTANCES) instanceFilter = null
}

export function initLog(): void {
  filterNode = el<HTMLSelectElement>('log-instance')
  filterNode.addEventListener('change', () => {
    const value = filterNode?.value ?? ALL_INSTANCES
    const next = Number(value)
    instanceFilter = value === ALL_INSTANCES || !Number.isInteger(next) ? null : next
    render(true)
  })
  subscribe(syncFilterOptions)
}
