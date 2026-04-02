interface BadgeProps {
  status: 'pending' | 'processing' | 'success' | 'failed' | 'none'
  label?: string
}

export function Badge({ status, label }: BadgeProps) {
  const statusLabels = {
    pending: '等待中',
    processing: '生成中',
    success: '已完成',
    failed: '失败',
    none: '未开始',
  }

  return (
    <span className={`badge badge--${status}`}>
      {label || statusLabels[status]}
    </span>
  )
}
