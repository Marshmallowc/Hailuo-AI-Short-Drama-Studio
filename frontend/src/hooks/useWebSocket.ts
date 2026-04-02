import { useCallback, useEffect, useRef, useState } from 'react'
import type { WsShotUpdate } from '../types'

interface UseWebSocketOptions {
  projectId: string
  onUpdate: (event: WsShotUpdate) => void
}

interface UseWebSocketReturn {
  connected: boolean
}

export function useWebSocket({
  projectId,
  onUpdate,
}: UseWebSocketOptions): UseWebSocketReturn {
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const onUpdateRef = useRef(onUpdate)

  // Keep callback ref stable
  useEffect(() => {
    onUpdateRef.current = onUpdate
  }, [onUpdate])

  const connect = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${protocol}//${window.location.host}/ws/progress/${projectId}`
    const ws = new WebSocket(url)

    ws.onopen = () => setConnected(true)
    ws.onclose = () => {
      setConnected(false)
      // Auto-reconnect after 3 seconds
      setTimeout(connect, 3000)
    }
    ws.onerror = () => ws.close()
    ws.onmessage = (event) => {
      try {
        const data: WsShotUpdate = JSON.parse(event.data)
        onUpdateRef.current(data)
      } catch {
        // ignore malformed messages
      }
    }

    wsRef.current = ws
  }, [projectId])

  useEffect(() => {
    connect()
    return () => {
      wsRef.current?.close()
    }
  }, [connect])

  return { connected }
}
