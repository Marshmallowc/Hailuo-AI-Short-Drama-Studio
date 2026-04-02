import React, { useEffect, useState } from 'react';
import type { RhythmAnalysisSchema } from '../types';

interface RhythmAnalyzerProps {
  analysis: RhythmAnalysisSchema;
  onClose: () => void;
}

export function RhythmAnalyzer({ analysis, onClose }: RhythmAnalyzerProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
    return () => setIsVisible(false);
  }, []);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(onClose, 400); // Wait for slide-out animation
  };

  // Combine and sort events for a timeline-like view
  const events = [
    ...analysis.highlights.map(h => ({ ...h, eventType: 'highlight' as const })),
    ...analysis.risks.map(r => ({ ...r, eventType: 'risk' as const }))
  ].sort((a, b) => a.shot_index - b.shot_index);

  return (
    <div className="drawer-overlay" onClick={handleClose}>
      <div 
        className="drawer-content" 
        onClick={e => e.stopPropagation()}
        style={{ transform: isVisible ? 'translateX(0)' : 'translateX(100%)', transition: 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }}
      >
        {/* Header Section */}
        <header className="audit-score-card">
          <div className="flex justify-between items-start mb-6">
            <div>
              <div style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', opacity: 0.8, letterSpacing: '0.1em', marginBottom: '8px' }}>
                RHYTHM SCORE
              </div>
              <div style={{ fontSize: '64px', fontWeight: 900, lineHeight: 1, letterSpacing: '-0.02em' }}>
                {analysis.score}
              </div>
            </div>
            <button 
              onClick={handleClose}
              style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', padding: '8px 16px', borderRadius: '20px', cursor: 'pointer', fontWeight: 700, fontSize: '13px' }}
            >
              CLOSE REPORT
            </button>
          </div>
          <p style={{ fontSize: '14px', lineHeight: 1.6, opacity: 0.9, fontWeight: 500 }}>
            {analysis.summary}
          </p>
        </header>

        {/* Heatmap Section */}
        <div style={{ padding: '24px 32px 0' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#94a3b8', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            EPISODE PACING HEATMAP
          </div>
          <div className="heatmap-container">
            {Array.from({ length: 20 }).map((_, i) => {
              const hasRisk = analysis.risks.some(r => Math.floor(r.shot_index / 5) === Math.floor(i / (20/4))); // Simplified grouping
              return (
                <div 
                  key={i} 
                  className="heatmap-bar" 
                  style={{ 
                    flex: 1, 
                    background: hasRisk ? '#fca5a5' : '#86efac', 
                    opacity: 0.4 + (Math.random() * 0.6) // Mock intensity variation
                  }} 
                />
              );
            })}
          </div>
        </div>

        {/* Timeline Content */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '32px' }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#1e293b', marginBottom: '24px', borderBottom: '2px solid #f1f5f9', paddingBottom: '12px' }}>
            DETAILED AUDIT LOG
          </div>
          
          <div className="flex-col gap-6">
            {events.map((event, idx) => (
              <div 
                key={idx} 
                className={`diagnostic-item ${event.eventType === 'highlight' ? 'diagnostic-item--highlight' : 'diagnostic-item--risk'}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.05em', color: event.eventType === 'highlight' ? '#00b42a' : '#f53f3f', textTransform: 'uppercase' }}>
                    {event.eventType === 'highlight' ? 'HIGHLIGHT' : (event as any).risk_level + ' RISK'}
                  </div>
                  <div style={{ fontFamily: 'monospace', fontSize: '12px', color: '#94a3b8' }}>
                    SHOT {String(event.shot_index + 1).padStart(2, '0')}
                  </div>
                </div>

                <div style={{ fontSize: '14px', fontWeight: 600, color: '#1e293b', lineHeight: 1.5, marginBottom: '8px' }}>
                  {event.eventType === 'highlight' ? (event as any).description : (event as any).reason}
                </div>

                {event.eventType === 'risk' && (
                  <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', marginTop: '12px', borderLeft: '2px solid #cbd5e1' }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>FIX SUGGESTION</div>
                    <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                      {(event as any).fix_suggestion}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </main>

        {/* Footer Note */}
        <footer style={{ padding: '20px 32px', background: '#f8fafc', fontSize: '12px', color: '#94a3b8', borderTop: '1px solid #f1f5f9' }}>
          Report generated by Global Rhythm Audit Engine v2.0
        </footer>
      </div>
    </div>
  );
}
