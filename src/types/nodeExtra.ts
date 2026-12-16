export type UnlockStatus = 'unlocked' | 'restricted' | 'blocked' | 'unknown'

export interface UnlockItem {
  service: string
  status: UnlockStatus
  region?: string
  method?: string
}

export interface IpStackQuality {
  ipType?: string
  usageType?: string
  asn?: string
  org?: string
  riskLevel?: string
  riskScore?: string
  blacklist?: string
  smtp25?: string
  unlocks?: UnlockItem[]
}

export interface CarrierRoute {
  carrier: 'ct' | 'cu' | 'cm'
  label?: string
  forward?: string
  returnRoute?: string
  latencyMs?: number | null
  lossPercent?: number | null
  note?: string
}

export interface SpeedTestRow {
  label: string
  downMbps?: number | null
  upMbps?: number | null
  retransmitPercent?: number | null
  downLatencyMs?: number | null
  upLatencyMs?: number | null
  failed?: boolean
}

export type SpeedTestFamily = 'v4' | 'v6' | 'international'

export interface SpeedTestGroup {
  id: string
  family: SpeedTestFamily
  regionLabel: string
  rows: SpeedTestRow[]
}

export interface HardwareFioMetrics {
  rnd4kQ1Read?: string
  rnd4kQ1Write?: string
  rnd4kQ32Read?: string
  rnd4kQ32Write?: string
  seq1mQ1Read?: string
  seq1mQ1Write?: string
  seq1mQ8Read?: string
  seq1mQ8Write?: string
}

export interface HardwareQualityData {
  hqScore?: number
  hqRank?: string
  hqBreakdown?: string
  cpuModel?: string
  sysbenchCpu?: number
  gb5Single?: number
  gb5Multi?: number
  gb5Url?: string
  memReadMBs?: number
  memWriteMBs?: number
  memLatencyNs?: number
  memOvercommit?: string
  fio?: HardwareFioMetrics
}

export interface ReportLinks {
  ipQuality?: string
  netQualityV4?: string
  netQualityV6?: string
  tcpQuality?: string
  hardwareQuality?: string
  geekbench5?: string
  fullReport?: string
}

export interface ExtraBadge {
  label: string
  tone?: 'emerald' | 'blue' | 'amber' | 'red' | 'purple' | 'muted'
}

export interface NodeExtraData {
  updatedAt?: string
  summary?: string
  ips?: {
    v4?: string
    v6?: string
  }
  badges?: ExtraBadge[]
  bgp?: {
    upstreamsV4?: string
    upstreamsV6?: string
    carrierNote?: string
    congestion?: string
  }
  ipQuality?: {
    v4?: IpStackQuality
    v6?: IpStackQuality
  }
  routes?: {
    v4?: CarrierRoute[]
    v6?: CarrierRoute[]
    cernetSummary?: string
  }
  speedTests?: SpeedTestGroup[]
  hardware?: HardwareQualityData
  reports?: ReportLinks
}

export interface NodeExtraPayload {
  version?: number
  updatedAt?: string
  nodes: Record<string, NodeExtraData>
}
