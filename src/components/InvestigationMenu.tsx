import React, { useState } from 'react';
import { Check, Link2, Play, X } from 'lucide-react';
import {
  CHARACTER_PROFILES,
  CLUE_CONNECTIONS,
  EVIDENCE_ITEMS,
} from '../data/storyData';
import { ChapterId, EvidenceItem } from '../types/game';

interface InvestigationMenuProps {
  currentChapter: ChapterId;
  evidenceIds: string[];
  connectedClueIds: string[];
  relationships: { marcus: number; sarah: number };
  decisions: Record<string, string>;
  onConnectClue: (connectionId: string) => void;
  onPlayRecordingCue: () => void;
  onClose: () => void;
}

type TabKey = 'board' | 'evidence' | 'documents' | 'recordings' | 'profiles';

export const InvestigationMenu: React.FC<InvestigationMenuProps> = ({
  currentChapter,
  evidenceIds,
  connectedClueIds,
  relationships,
  decisions,
  onConnectClue,
  onPlayRecordingCue,
  onClose,
}) => {
  const [tab, setTab] = useState<TabKey>('board');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [boardPickA, setBoardPickA] = useState<string | null>(null);
  const [boardFeedback, setBoardFeedback] = useState<string | null>(null);
  const [playingRecId, setPlayingRecId] = useState<string | null>(null);

  const ownedItems = EVIDENCE_ITEMS.filter((item) => evidenceIds.includes(item.id));
  const selectedItem: EvidenceItem | undefined =
    ownedItems.find((i) => i.id === selectedItemId) ?? ownedItems[0];

  const handleBoardNodeClick = (id: string) => {
    if (!boardPickA) {
      setBoardPickA(id);
      setBoardFeedback('Select a second clue to test a connection.');
      return;
    }
    if (boardPickA === id) {
      setBoardPickA(null);
      setBoardFeedback(null);
      return;
    }
    const match = CLUE_CONNECTIONS.find(
      (c) =>
        (c.fromId === boardPickA && c.toId === id) ||
        (c.fromId === id && c.toId === boardPickA),
    );
    if (match) {
      if (!connectedClueIds.includes(match.id)) {
        onConnectClue(match.id);
      }
      setBoardFeedback(`Connected: ${match.title} — ${match.insight}`);
    } else {
      setBoardFeedback('No direct link between those two entries yet.');
    }
    setBoardPickA(null);
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'board', label: 'Evidence Board' },
    { key: 'evidence', label: 'Evidence' },
    { key: 'documents', label: 'Documents' },
    { key: 'recordings', label: 'Recordings' },
    { key: 'profiles', label: 'Characters' },
  ];

  const filteredList = (listTab: TabKey) => {
    if (listTab === 'documents') {
      return ownedItems.filter((i) => i.category === 'document');
    }
    if (listTab === 'recordings') {
      return ownedItems.filter((i) => i.category === 'recording');
    }
    return ownedItems;
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0f12]/90 p-4 sm:p-8">
      <div className="flex h-full max-h-[680px] w-full max-w-5xl flex-col border border-[#2a313b] bg-[#13161b]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252c35] px-6 py-4">
          <div className="flex items-baseline gap-4">
            <h2 className="font-display text-2xl font-semibold text-[#edeae2]">
              Case File
            </h2>
            <span className="text-xs text-[#9fa5ad] tabular-nums">
              {ownedItems.length} Entries · {connectedClueIds.length} Connected
            </span>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 border border-[#2a313b] px-3 py-1.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/65 hover:text-[#edeae2]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-[#252c35] px-6 pt-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === t.key
                  ? 'border-[#c8a25a] text-[#edeae2]'
                  : 'border-transparent text-[#8f969f] hover:text-[#c7ccd2]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden p-6">
          {tab === 'board' && (
            <div className="flex h-full flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9fa5ad]">
                <span>
                  Click two clues on the board to link them and uncover hidden connections.
                </span>
                {boardFeedback && (
                  <span className="text-[#c8a25a]">{boardFeedback}</span>
                )}
              </div>

              <div className="relative flex-1 overflow-hidden border border-[#252c35] bg-[#0f1216]">
                {/* SVG Connection Threads */}
                <svg className="pointer-events-none absolute inset-0 h-full w-full">
                  {CLUE_CONNECTIONS.filter((c) => connectedClueIds.includes(c.id)).map((c) => {
                    const from = EVIDENCE_ITEMS.find((i) => i.id === c.fromId);
                    const to = EVIDENCE_ITEMS.find((i) => i.id === c.toId);
                    if (!from || !to) return null;
                    return (
                      <line
                        key={c.id}
                        x1={`${from.boardX}%`}
                        y1={`${from.boardY}%`}
                        x2={`${to.boardX}%`}
                        y2={`${to.boardY}%`}
                        stroke="#c8a25a"
                        strokeWidth="1.8"
                        strokeOpacity="0.82"
                      />
                    );
                  })}
                </svg>

                {ownedItems.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-[#8f969f]">
                    Examine objects in Aster City to populate your evidence board.
                  </div>
                ) : (
                  ownedItems.map((item) => {
                    const isPicked = boardPickA === item.id;
                    const isLinked = CLUE_CONNECTIONS.some(
                      (c) =>
                        connectedClueIds.includes(c.id) &&
                        (c.fromId === item.id || c.toId === item.id),
                    );
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleBoardNodeClick(item.id)}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 border px-3 py-2 text-left transition-colors ${
                          isPicked
                            ? 'border-[#dfc07f] bg-[#24201a] text-[#edeae2]'
                            : isLinked
                              ? 'border-[#c8a25a]/65 bg-[#191d23] text-[#edeae2]'
                              : 'border-[#2f3742] bg-[#14171c] text-[#c7ccd2] hover:border-[#c8a25a]/60'
                        }`}
                        style={{
                          left: `${Math.min(86, Math.max(14, item.boardX))}%`,
                          top: `${Math.min(84, Math.max(14, item.boardY))}%`,
                          maxWidth: '175px',
                        }}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] text-[#c8a25a]">
                          {isLinked ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                          <span>Ch. {item.chapter}</span>
                        </div>
                        <div className="mt-0.5 truncate text-xs font-medium">{item.title}</div>
                      </button>
                    );
                  })
                )}
              </div>

              {connectedClueIds.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CLUE_CONNECTIONS.filter((c) => connectedClueIds.includes(c.id)).map((c) => (
                    <div
                      key={c.id}
                      className="border border-[#c8a25a]/35 bg-[#181b20] px-3.5 py-2.5 text-xs"
                    >
                      <div className="font-medium text-[#c8a25a]">{c.title}</div>
                      <p className="mt-1 text-[#b6bcc4]">{c.insight}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(tab === 'evidence' || tab === 'documents' || tab === 'recordings') && (
            <div className="grid h-full grid-cols-1 gap-6 md:grid-cols-12">
              <div className="archive-scroll overflow-y-auto border-r border-[#252c35] pr-4 md:col-span-5">
                {filteredList(tab).length === 0 ? (
                  <p className="text-sm text-[#8f969f]">
                    No entries collected in this section yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {filteredList(tab).map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setSelectedItemId(item.id)}
                        className={`border px-4 py-3 text-left transition-colors ${
                          selectedItem?.id === item.id
                            ? 'border-[#c8a25a]/75 bg-[#1c2026]'
                            : 'border-[#252c35] bg-[#15181e] hover:border-[#39424f]'
                        }`}
                      >
                        <div className="text-[11px] text-[#9fa5ad]">{item.subtitle}</div>
                        <div className="mt-0.5 text-sm font-medium text-[#edeae2]">
                          {item.title}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="archive-scroll overflow-y-auto md:col-span-7">
                {selectedItem ? (
                  <div>
                    <p className="text-xs text-[#c8a25a]">{selectedItem.subtitle}</p>
                    <h3 className="mt-1 font-display text-3xl font-semibold text-[#edeae2]">
                      {selectedItem.title}
                    </h3>
                    <p className="mt-3 text-sm font-medium text-[#c7ccd2]">
                      {selectedItem.summary}
                    </p>
                    <div className="mt-5 whitespace-pre-line border-t border-[#252c35] pt-4 text-sm leading-relaxed text-[#b6bcc4]">
                      {selectedItem.detailText}
                    </div>

                    {selectedItem.transcript && (
                      <div className="mt-6 border border-[#2a313b] bg-[#0f1216] p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-medium text-[#c8a25a]">
                            Audio Transcript
                          </span>
                          <button
                            onClick={() => {
                              setPlayingRecId(selectedItem.id);
                              onPlayRecordingCue();
                            }}
                            className="flex items-center gap-1.5 border border-[#c8a25a]/60 px-3 py-1 text-xs text-[#edeae2] hover:bg-[#1e232b]"
                          >
                            <Play className="h-3 w-3 text-[#c8a25a]" />
                            <span>{playingRecId === selectedItem.id ? 'Replay' : 'Play'}</span>
                          </button>
                        </div>
                        <div className="space-y-2 font-mono text-xs text-[#c7ccd2]">
                          {selectedItem.transcript.map((line, idx) => (
                            <p key={idx}>{line}</p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#8f969f]">Select an item to review its details.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'profiles' && (
            <div className="archive-scroll grid h-full grid-cols-1 gap-4 overflow-y-auto md:grid-cols-2">
              {CHARACTER_PROFILES.filter((c) => c.firstSeenChapter <= currentChapter).map((c) => {
                const rel =
                  c.id === 'marcus'
                    ? relationships.marcus
                    : c.id === 'sarah'
                      ? relationships.sarah
                      : null;
                return (
                  <div key={c.id} className="border border-[#252c35] bg-[#16191f] p-5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-2xl font-semibold text-[#edeae2]">
                        {c.name}
                      </h3>
                      <span className="text-xs text-[#c8a25a]">
                        {c.role} · Age {c.age}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#b6bcc4]">{c.summary}</p>
                    <ul className="mt-4 space-y-1.5 border-t border-[#252c35] pt-3 text-xs text-[#9fa5ad]">
                      {c.notes.map((n, i) => (
                        <li key={i}>— {n}</li>
                      ))}
                    </ul>
                    {rel !== null && (
                      <p className="mt-3 text-xs text-[#c8a25a]">
                        Trust standing: {rel > 0 ? 'Trusting' : rel < 0 ? 'Guarded' : 'Neutral'}
                      </p>
                    )}
                  </div>
                );
              })}

              {Object.keys(decisions).length > 0 && (
                <div className="border border-[#252c35] bg-[#16191f] p-5 md:col-span-2">
                  <h4 className="text-xs font-medium tracking-wider text-[#c8a25a]">
                    Recorded Decisions
                  </h4>
                  <div className="mt-3 space-y-1.5 text-xs text-[#c7ccd2]">
                    {Object.entries(decisions).map(([k, val]) => (
                      <p key={k}>— {val}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
