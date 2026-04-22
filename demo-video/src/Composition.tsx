import React from 'react';
import {
  AbsoluteFill, Audio, Sequence, Video, staticFile,
  useCurrentFrame, interpolate, spring, useVideoConfig,
} from 'remotion';

// ── Colors ──
const BG = '#050505';
const YELLOW = '#f0b90b';
const GREEN = '#10b981';
const GLASS = 'rgba(255,255,255,0.04)';
const GLASS_BORDER = 'rgba(255,255,255,0.08)';

// ── Animated Grid Background ──
const GridBG: React.FC = () => {
  const frame = useCurrentFrame();
  const offset = (frame * 0.3) % 60;
  const lines: React.ReactNode[] = [];
  for (let i = -1; i < 35; i++) {
    const y = i * 60 + offset;
    lines.push(<div key={`h${i}`} style={{ position: 'absolute', top: y, left: 0, width: '100%', height: 1, background: 'rgba(240,185,11,0.04)' }} />);
  }
  for (let i = 0; i < 33; i++) {
    const x = i * 60;
    lines.push(<div key={`v${i}`} style={{ position: 'absolute', top: 0, left: x, width: 1, height: '100%', background: 'rgba(240,185,11,0.04)' }} />);
  }
  return <AbsoluteFill style={{ overflow: 'hidden' }}>{lines}</AbsoluteFill>;
};

// ── Scene 1: The Hook (0-25s) ──
// Helper: visibility with fade-in/out for a phase
const phaseOp = (frame: number, start: number, end: number, fadeLen = 12) => {
  const fadeIn = interpolate(frame, [start, start + fadeLen], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const fadeOut = interpolate(frame, [end - fadeLen, end], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return Math.min(fadeIn, fadeOut);
};

// Fake token tickers for the scrolling wall
const TICKERS = [
  'PEPE', 'DOGE', 'SHIB', 'FLOKI', 'BONK', 'WIF', 'MEME', 'BOME', 'HODL', 'PUMP',
  'COPE', 'FOMO', 'WOJAK', 'CHAD', 'BASED', 'MOON', 'LAMBO', 'WAGMI', 'NGMI', 'REKT',
  'APE', 'SNEK', 'FROG', 'CAT', 'BIRD', 'BULL', 'BEAR', 'YOLO', 'DEGEN', 'GEM',
];

const IntroScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ── Continuous background effects ──
  const scanY = (frame * 5) % 1080;
  const scan2Y = ((frame * 3) + 540) % 1080;
  const pulse = Math.sin(frame * 0.08) * 0.3 + 0.7;

  const particles = Array.from({ length: 40 }, (_, i) => ({
    x: (i * 137 + 50) % 1920,
    y: ((frame * (1.2 + (i % 5) * 0.6) + i * 70) % 1200) - 60,
    size: 2 + (i % 4),
    op: 0.1 + (i % 5) * 0.06,
  }));

  // ── Phase boundaries (frames) ──
  // P1: Radar (0-90)  P2: Counter (70-180)  P3: Fail (160-250)
  // P4: Ticker Wall (230-350)  P5: Question (330-420)
  // P6: Title Slam (400-540)  P7: Badges (520-660)  P8: Tagline (640-750)

  // ── P1: Radar pulse (0-90) ──
  const p1Op = phaseOp(frame, 0, 90);
  const radarAngle = frame * 4;
  const radarRing1 = interpolate(frame, [0, 60], [0, 3], { extrapolateRight: 'clamp' });
  const radarRing2 = interpolate(frame, [15, 70], [0, 2.5], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const radarRing3 = interpolate(frame, [30, 80], [0, 2], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ── P2: Stat counter (70-180) ──
  const p2Op = phaseOp(frame, 70, 180);
  const tokenCount = Math.min(Math.floor(interpolate(frame, [75, 150], [0, 500], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })), 500);

  // ── P3: Red fail flash (160-250) ──
  const p3Op = phaseOp(frame, 160, 250);
  const failPct = Math.min(Math.floor(interpolate(frame, [165, 220], [0, 95], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })), 95);
  const flashIntensity = frame >= 160 && frame < 175 ? interpolate(frame, [160, 167, 175], [0, 0.3, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;

  // ── P4: Scrolling ticker wall (230-350) ──
  const p4Op = phaseOp(frame, 230, 350);

  // ── P5: Provocative question (330-420) ──
  const p5Op = phaseOp(frame, 330, 420);
  const questionScale = spring({ frame: frame - 335, fps, config: { damping: 10, mass: 0.5 } });

  // ── P6: Title slam (400-540) ──
  const p6Op = phaseOp(frame, 400, 750, 8); // doesn't fully fade out, lingers
  const slamProgress = spring({ frame: frame - 405, fps, config: { damping: 7, mass: 0.3, stiffness: 150 } });
  const titleScale = interpolate(slamProgress, [0, 1], [5, 1]);
  const titleOp = interpolate(slamProgress, [0, 1], [0, 1]);
  const ringBurst = spring({ frame: frame - 405, fps, config: { damping: 6, mass: 0.4 } });

  // ── P7: Feature badges (520-660) ──
  const badges = ['📡 Real-Time Monitor', '🧠 GPT-4o Scorer', '🛡️ Guardian Gate', '🥞 PancakeSwap V3'];

  // ── P8: Tagline (640-750) ──
  const p8Op = phaseOp(frame, 640, 750, 15);
  const tagY = interpolate(spring({ frame: frame - 645, fps, config: { damping: 14 } }), [0, 1], [40, 0]);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>

      {/* Red flash overlay for P3 */}
      <AbsoluteFill style={{ background: `rgba(239,68,68,${flashIntensity})`, zIndex: 5 }} />

      {/* Particle rain (constant) */}
      {particles.map((p, i) => (
        <div key={i} style={{
          position: 'absolute', left: p.x, top: p.y,
          width: p.size, height: p.size, borderRadius: '50%',
          background: YELLOW, opacity: p.op,
          boxShadow: `0 0 ${p.size * 3}px ${YELLOW}`,
        }} />
      ))}

      {/* Dual scanning lines */}
      <div style={{
        position: 'absolute', top: scanY, left: 0, width: '100%', height: 2,
        background: `linear-gradient(90deg, transparent 5%, ${YELLOW} 50%, transparent 95%)`,
        boxShadow: `0 0 20px ${YELLOW}`, opacity: 0.35,
      }} />
      <div style={{
        position: 'absolute', top: scan2Y, left: 0, width: '100%', height: 1,
        background: `linear-gradient(90deg, transparent 10%, ${GREEN} 50%, transparent 90%)`,
        boxShadow: `0 0 15px ${GREEN}`, opacity: 0.2,
      }} />

      {/* ═══ P1: RADAR PULSE (0-90) ═══ */}
      <div style={{ position: 'absolute', opacity: p1Op }}>
        {[radarRing1, radarRing2, radarRing3].map((s, i) => (
          <div key={i} style={{
            position: 'absolute', width: 200, height: 200, borderRadius: '50%',
            border: `${3 - i}px solid rgba(240,185,11,${0.6 - i * 0.15})`,
            transform: `translate(-50%, -50%) scale(${s})`,
            left: '50%', top: '50%',
          }} />
        ))}
        {/* Radar sweep line */}
        <div style={{
          position: 'absolute', width: 300, height: 2, left: '50%', top: '50%',
          background: `linear-gradient(90deg, ${YELLOW}, transparent)`,
          transformOrigin: '0 0', transform: `rotate(${radarAngle}deg)`,
          boxShadow: `0 0 10px ${YELLOW}`,
        }} />
        {/* Center dot */}
        <div style={{
          position: 'absolute', width: 12, height: 12, borderRadius: '50%',
          background: YELLOW, left: 'calc(50% - 6px)', top: 'calc(50% - 6px)',
          boxShadow: `0 0 20px ${YELLOW}`,
        }} />
        <div style={{
          position: 'absolute', top: 340, left: '50%', transform: 'translateX(-50%)',
          color: 'rgba(255,255,255,0.4)', fontSize: 22, fontFamily: "'Inter', sans-serif",
          letterSpacing: 8, textTransform: 'uppercase',
        }}>
          SCANNING BNB CHAIN...
        </div>
      </div>

      {/* ═══ P2: STAT COUNTER (70-180) ═══ */}
      <div style={{
        position: 'absolute', opacity: p2Op,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
      }}>
        <div style={{
          color: YELLOW, fontSize: 200, fontWeight: 900, fontFamily: "'Inter', sans-serif",
          letterSpacing: -8, lineHeight: 1,
          textShadow: `0 0 40px rgba(240,185,11,0.4)`,
        }}>
          {tokenCount}
        </div>
        <div style={{
          color: 'rgba(255,255,255,0.5)', fontSize: 38, fontFamily: "'Inter', sans-serif",
          fontWeight: 300, letterSpacing: 8, textTransform: 'uppercase', marginTop: 12,
        }}>
          tokens launched today
        </div>
      </div>

      {/* ═══ P3: RED FAIL FLASH (160-250) ═══ */}
      <div style={{
        position: 'absolute', opacity: p3Op, textAlign: 'center',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
      }}>
        <div style={{
          color: '#ef4444', fontSize: 220, fontWeight: 900, fontFamily: "'Inter', sans-serif",
          lineHeight: 1, textShadow: '0 0 60px rgba(239,68,68,0.5)',
        }}>
          {failPct}%
        </div>
        <div style={{
          color: 'rgba(255,255,255,0.6)', fontSize: 44, fontFamily: "'Inter', sans-serif",
          fontWeight: 400, letterSpacing: 4, marginTop: 16,
        }}>
          WILL NEVER GRADUATE
        </div>
        {/* Danger bar */}
        <div style={{
          marginTop: 40, width: 600, height: 6, borderRadius: 3,
          background: 'rgba(255,255,255,0.08)',
        }}>
          <div style={{
            width: `${failPct}%`, height: '100%', borderRadius: 3,
            background: 'linear-gradient(90deg, #ef4444, #dc2626)',
            boxShadow: '0 0 15px rgba(239,68,68,0.5)',
          }} />
        </div>
      </div>

      {/* ═══ P4: SCROLLING TICKER WALL (230-350) ═══ */}
      <div style={{ position: 'absolute', opacity: p4Op, width: '100%', height: '100%' }}>
        {[0, 1, 2, 3, 4, 5].map(row => (
          <div key={row} style={{
            position: 'absolute', top: 100 + row * 150,
            display: 'flex', gap: 24, whiteSpace: 'nowrap',
            transform: `translateX(${row % 2 === 0 ? -(frame * 2 % 1200) : -(600 - frame * 1.5 % 1200)}px)`,
          }}>
            {TICKERS.concat(TICKERS).map((t, i) => {
              const isHot = t === 'HODL' || t === 'PEPE' || t === 'BONK';
              return (
                <div key={`${row}-${i}`} style={{
                  padding: '12px 28px', borderRadius: 12,
                  background: isHot ? 'rgba(240,185,11,0.12)' : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${isHot ? 'rgba(240,185,11,0.4)' : 'rgba(255,255,255,0.06)'}`,
                }}>
                  <span style={{
                    color: isHot ? YELLOW : 'rgba(255,255,255,0.3)',
                    fontSize: 22, fontWeight: isHot ? 700 : 400,
                    fontFamily: "'Inter', sans-serif",
                  }}>
                    ${t}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
        {/* Central overlay text */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          padding: '20px 50px', borderRadius: 20,
          background: 'rgba(5,5,5,0.85)', border: `1px solid rgba(240,185,11,0.3)`,
          boxShadow: `0 0 40px rgba(5,5,5,0.9)`,
        }}>
          <span style={{
            color: 'rgba(255,255,255,0.5)', fontSize: 28, fontFamily: "'Inter', sans-serif",
            letterSpacing: 4, textTransform: 'uppercase',
          }}>
            Which ones will graduate?
          </span>
        </div>
      </div>

      {/* ═══ P5: PROVOCATIVE QUESTION (330-420) ═══ */}
      <div style={{
        position: 'absolute', opacity: p5Op,
        transform: `scale(${interpolate(questionScale, [0, 1], [0.7, 1])})`,
        textAlign: 'center',
      }}>
        <div style={{
          color: '#fff', fontSize: 64, fontWeight: 700, fontFamily: "'Inter', sans-serif",
          lineHeight: 1.3,
        }}>
          No human can watch<br />
          <span style={{ color: YELLOW, fontSize: 80, textShadow: `0 0 30px rgba(240,185,11,0.4)` }}>500 curves</span>
          <br />at once.
        </div>
      </div>

      {/* ═══ P6: TITLE SLAM (400-540+) ═══ */}
      {frame >= 400 && (
        <div style={{ position: 'absolute', opacity: p6Op * titleOp }}>
          {/* Shockwave rings */}
          {[1, 1.6, 2.2].map((mult, i) => (
            <div key={i} style={{
              position: 'absolute', width: 400, height: 400, borderRadius: '50%',
              border: `${3 - i}px solid rgba(240,185,11,${interpolate(ringBurst, [0, 1], [0.7, 0.05])})`,
              transform: `translate(-50%, -50%) scale(${interpolate(ringBurst, [0, 1], [0, mult * 2])})`,
              left: '50%', top: '50%',
            }} />
          ))}
          {/* Core glow */}
          <div style={{
            position: 'absolute', width: 300, height: 300, borderRadius: '50%',
            left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, rgba(240,185,11,${pulse * 0.2}) 0%, transparent 70%)`,
            boxShadow: `0 0 ${100 * pulse}px ${40 * pulse}px rgba(240,185,11,${pulse * 0.12})`,
          }} />
          {/* Title text */}
          <div style={{
            transform: `scale(${titleScale})`, textAlign: 'center',
            position: 'absolute', left: '50%', top: '50%',
            width: 1200, marginLeft: -600, marginTop: -60,
          }}>
            <div style={{
              color: YELLOW, fontSize: 150, fontWeight: 900, fontFamily: "'Inter', sans-serif",
              letterSpacing: -5,
              textShadow: `0 0 80px rgba(240,185,11,0.7), 0 0 160px rgba(240,185,11,0.3)`,
            }}>
              CurveSniper
            </div>
          </div>
        </div>
      )}

      {/* ═══ P7: FEATURE BADGES FLY-IN (520-660) ═══ */}
      {frame >= 520 && (
        <div style={{
          position: 'absolute', bottom: 200,
          display: 'flex', gap: 20, justifyContent: 'center', width: '100%',
        }}>
          {badges.map((badge, i) => {
            const bProg = spring({ frame: frame - (525 + i * 18), fps, config: { damping: 12 } });
            const bOp = interpolate(bProg, [0, 1], [0, 1]);
            const bY = interpolate(bProg, [0, 1], [50, 0]);
            return (
              <div key={badge} style={{
                opacity: bOp, transform: `translateY(${bY}px)`,
                padding: '14px 28px', borderRadius: 14,
                background: 'rgba(255,255,255,0.04)', border: `1px solid rgba(240,185,11,0.2)`,
                backdropFilter: 'blur(10px)',
              }}>
                <span style={{
                  color: 'rgba(255,255,255,0.75)', fontSize: 20, fontWeight: 600,
                  fontFamily: "'Inter', sans-serif",
                }}>
                  {badge}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ P8: TAGLINE (640-750) ═══ */}
      {frame >= 640 && (
        <div style={{
          position: 'absolute', top: 750, textAlign: 'center', width: '100%',
          opacity: p8Op, transform: `translateY(${tagY}px)`,
        }}>
          <span style={{
            color: 'rgba(255,255,255,0.6)', fontSize: 30, fontFamily: "'Inter', sans-serif",
            fontWeight: 300, letterSpacing: 6, textTransform: 'uppercase',
          }}>
            Security Middleware for the AI Agent Era
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ── Scene 2: The Pipeline (25-50s) ──
const PipelineScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const nodes = [
    { label: 'Monitor', sub: 'Direct RPC', color: YELLOW, icon: '📡' },
    { label: 'DGrid AI', sub: 'GPT-4o', color: '#8b5cf6', icon: '🧠' },
    { label: 'Guardian', sub: 'Safety Gate', color: GREEN, icon: '🛡️' },
    { label: 'PancakeSwap', sub: 'V3 Execution', color: '#f97316', icon: '🥞' },
  ];

  // Data packet position (cycles through 4 nodes)
  const cycleFrames = 120; // 4 seconds per cycle
  const packetProgress = (frame % cycleFrames) / cycleFrames;
  const packetNodeIdx = Math.floor(packetProgress * 4);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      {/* Title */}
      <div style={{
        position: 'absolute', top: 80,
        opacity: interpolate(spring({ frame, fps, config: { damping: 14 } }), [0, 1], [0, 1]),
      }}>
        <span style={{ color: '#fff', fontSize: 52, fontWeight: 700, fontFamily: "'Inter', sans-serif", letterSpacing: -1 }}>
          4-Stage Pipeline
        </span>
      </div>

      {/* Pipeline row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
        {nodes.map((node, i) => {
          const delay = i * 12;
          const appear = spring({ frame: frame - delay, fps, config: { damping: 12 } });
          const scale = interpolate(appear, [0, 1], [0.5, 1]);
          const op = interpolate(appear, [0, 1], [0, 1]);
          const isActive = packetNodeIdx === i;
          const glowIntensity = isActive ? 30 : 0;
          const borderColor = isActive ? node.color : GLASS_BORDER;

          return (
            <React.Fragment key={node.label}>
              {/* Node */}
              <div style={{
                width: 260, height: 160, borderRadius: 20,
                background: GLASS, backdropFilter: 'blur(20px)',
                border: `2px solid ${borderColor}`,
                boxShadow: isActive ? `0 0 ${glowIntensity}px ${node.color}, inset 0 0 20px rgba(255,255,255,0.03)` : `inset 0 0 20px rgba(255,255,255,0.03)`,
                display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
                transform: `scale(${scale})`, opacity: op,
                transition: 'box-shadow 0.3s',
              }}>
                <span style={{ fontSize: 36, marginBottom: 8 }}>{node.icon}</span>
                <span style={{ color: '#fff', fontSize: 24, fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>{node.label}</span>
                <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 16, fontFamily: "'Inter', sans-serif", marginTop: 4 }}>{node.sub}</span>
              </div>

              {/* Connector arrow */}
              {i < nodes.length - 1 && (
                <div style={{ width: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  <div style={{
                    width: '100%', height: 2,
                    background: `linear-gradient(90deg, ${nodes[i].color}, ${nodes[i + 1].color})`,
                    opacity: interpolate(spring({ frame: frame - (i * 12 + 20), fps }), [0, 1], [0, 0.6]),
                  }} />
                  {/* Traveling dot */}
                  {packetNodeIdx === i && (
                    <div style={{
                      position: 'absolute',
                      left: `${((frame % cycleFrames) / cycleFrames * 4 - i) * 100}%`,
                      width: 12, height: 12, borderRadius: '50%',
                      background: YELLOW, boxShadow: `0 0 16px ${YELLOW}`,
                    }} />
                  )}
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Bottom labels */}
      <div style={{ position: 'absolute', bottom: 140, display: 'flex', gap: 40 }}>
        {['Fail-Closed', '4 Kill Switches', 'Zero Trust'].map((label, i) => {
          const d = 60 + i * 15;
          const op = interpolate(spring({ frame: frame - d, fps }), [0, 1], [0, 1]);
          return (
            <div key={label} style={{
              opacity: op, padding: '10px 28px', borderRadius: 30,
              border: `1px solid ${GREEN}`, background: 'rgba(16,185,129,0.08)',
            }}>
              <span style={{ color: GREEN, fontSize: 20, fontWeight: 600, fontFamily: "'Inter', sans-serif" }}>{label}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ── Scene 3: The Live Proof (50-115s) ──
const VideoScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const frameScale = interpolate(spring({ frame, fps, config: { damping: 14 } }), [0, 1], [0.85, 1]);
  const frameOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: 'clamp' });

  // Floating badge pulses
  const badgePulse = Math.sin(frame * 0.06) * 0.15 + 1;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      {/* Browser frame */}
      <div style={{
        transform: `scale(${frameScale})`, opacity: frameOp,
        width: '82%', height: '78%',
        borderRadius: 20, overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '0 40px 80px -20px rgba(0,0,0,0.8), 0 0 40px rgba(240,185,11,0.08)',
      }}>
        {/* Title bar */}
        <div style={{
          height: 44, background: 'rgba(20,20,20,0.95)', display: 'flex', alignItems: 'center',
          padding: '0 20px', borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {['#ff5f56', '#ffbd2e', '#27c93f'].map(c => (
              <div key={c} style={{ width: 12, height: 12, borderRadius: '50%', background: c }} />
            ))}
          </div>
          <div style={{
            marginLeft: 24, padding: '5px 60px', borderRadius: 8,
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.04)',
          }}>
            <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: 13, fontFamily: "'Inter', sans-serif" }}>
              localhost:3000 — CurveSniper Dashboard
            </span>
          </div>
        </div>
        {/* Video */}
        <Video src={staticFile('dashboard_record.mp4')} startFrom={0} endAt={1950}
          style={{ width: '100%', height: 'calc(100% - 44px)', objectFit: 'cover' }} />
      </div>

      {/* Floating badge — AI Score */}
      <div style={{
        position: 'absolute', top: '12%', right: '6%',
        transform: `scale(${badgePulse})`,
        background: GLASS, backdropFilter: 'blur(16px)',
        border: `1px solid ${YELLOW}`, borderRadius: 16,
        padding: '16px 28px', boxShadow: `0 0 20px rgba(240,185,11,0.2)`,
      }}>
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, fontFamily: "'Inter', sans-serif", marginBottom: 4 }}>AI SCORE</div>
        <div style={{ color: YELLOW, fontSize: 42, fontWeight: 900, fontFamily: "'Inter', sans-serif" }}>85</div>
        <div style={{ color: YELLOW, fontSize: 14, fontWeight: 600, letterSpacing: 2, fontFamily: "'Inter', sans-serif" }}>HIGH</div>
      </div>

      {/* Floating badge — Guardian */}
      <div style={{
        position: 'absolute', bottom: '14%', right: '5%',
        transform: `scale(${1 + Math.sin(frame * 0.06 + 1) * 0.1})`,
        background: GLASS, backdropFilter: 'blur(16px)',
        border: `1px solid ${GREEN}`, borderRadius: 16,
        padding: '16px 28px', boxShadow: `0 0 20px rgba(16,185,129,0.2)`,
      }}>
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, fontFamily: "'Inter', sans-serif", marginBottom: 4 }}>GUARDIAN</div>
        <div style={{ color: GREEN, fontSize: 32, fontWeight: 900, fontFamily: "'Inter', sans-serif" }}>✓ SAFE</div>
      </div>
    </AbsoluteFill>
  );
};

// ── Scene 4: The Outro (115-137s) ──
const OutroScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const lines = ['FAIL-CLOSED.', 'AI-DRIVEN.', 'BUILT ON GUARDIAN.'];

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        {lines.map((line, i) => {
          const delay = i * 25;
          const prog = spring({ frame: frame - delay, fps, config: { damping: 12, mass: 0.6 } });
          const y = interpolate(prog, [0, 1], [60, 0]);
          const op = interpolate(prog, [0, 1], [0, 1]);
          const isLast = i === lines.length - 1;
          return (
            <div key={line} style={{
              opacity: op, transform: `translateY(${y}px)`, marginBottom: 20,
            }}>
              <span style={{
                color: isLast ? YELLOW : '#fff',
                fontSize: isLast ? 80 : 72, fontWeight: 900,
                fontFamily: "'Inter', sans-serif", letterSpacing: isLast ? 2 : -1,
                textShadow: isLast ? `0 0 40px rgba(240,185,11,0.5)` : 'none',
              }}>
                {line}
              </span>
            </div>
          );
        })}

        {/* Footer */}
        <div style={{
          opacity: interpolate(spring({ frame: frame - 90, fps }), [0, 1], [0, 1]),
          marginTop: 60,
        }}>
          <div style={{
            display: 'inline-block', padding: '14px 48px', borderRadius: 14,
            background: GLASS, border: `1px solid ${GLASS_BORDER}`,
          }}>
            <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 28, fontFamily: "'Inter', sans-serif" }}>
              github.com/bitnormie01/CurveSniper
            </span>
          </div>
          <div style={{ marginTop: 24 }}>
            <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 22, fontFamily: "'Inter', sans-serif" }}>
              Built for DoraHacks · Four.meme AI Sprint · BNB Chain
            </span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ── Main Composition ──
export const MyComposition: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <GridBG />
      <Audio src={staticFile('voiceover.mp3')} />

      <Sequence from={0} durationInFrames={750}>
        <IntroScene />
      </Sequence>

      <Sequence from={750} durationInFrames={750}>
        <PipelineScene />
      </Sequence>

      <Sequence from={1500} durationInFrames={1950}>
        <VideoScene />
      </Sequence>

      <Sequence from={3450} durationInFrames={660}>
        <OutroScene />
      </Sequence>

    </AbsoluteFill>
  );
};
