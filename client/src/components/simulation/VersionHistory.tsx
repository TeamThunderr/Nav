import { useState } from 'react';
import type { ItineraryVersion } from '../../data/tripControl.types';

interface Props {
    versions: ItineraryVersion[];
}

const TYPE_LABEL: Record<string, string> = {
    late_start: 'Late Start',
    transit_delay: 'Transit Delay',
    crowd_report: 'Crowd Swap',
    weather: 'Rain Reorder',
};

const TYPE_COLOR: Record<string, string> = {
    late_start: '#f59e0b',
    transit_delay: '#6c8fff',
    crowd_report: '#f87171',
    weather: '#22D3EE',
};

export default function VersionHistory({ versions }: Props) {
    const [open, setOpen] = useState(false);

    if (versions.length === 0) return null;

    return (
        <div className="vh-wrap" style={{ width: open ? '340px' : 'fit-content' }}>
            <button className="vh-toggle" onClick={() => setOpen(v => !v)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 16 }}>📜</span>
                    <span>Plan History</span>
                </span>
                <span className="vh-count">{versions.length}</span>
                <svg
                    width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                    style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform 0.2s', marginLeft: 8 }}
                >
                    <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>

            {open && (
                <div className="vh-list">
                    {[...versions].reverse().map(v => (
                        <div key={v.version} className="vh-item">
                            <div className="vh-item-left">
                                <span
                                    className="vh-version-badge"
                                    style={{ background: `${TYPE_COLOR[v.disruptionType]}22`, color: TYPE_COLOR[v.disruptionType], border: `1px solid ${TYPE_COLOR[v.disruptionType]}44` }}
                                >
                                    v{v.version}
                                </span>
                                <div>
                                    <p className="vh-type">{TYPE_LABEL[v.disruptionType] ?? v.disruptionType}</p>
                                    <p className="vh-reason">{v.reason}</p>
                                </div>
                            </div>
                            <div className="vh-item-right">
                                <span className="vh-score">{v.resilienceScore}</span>
                                <span className="vh-time">
                                    {new Date(v.acceptedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>
                        </div>
                    ))}

                    {/* Original baseline */}
                    <div className="vh-item vh-item--baseline">
                        <div className="vh-item-left">
                            <span className="vh-version-badge" style={{ background: '#ffffff10', color: '#94a3b8', border: '1px solid #ffffff15' }}>
                                v1
                            </span>
                            <div>
                                <p className="vh-type">Original Plan</p>
                                <p className="vh-reason">AI-generated baseline</p>
                            </div>
                        </div>
                        <div className="vh-item-right">
                            <span className="vh-score">88</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
