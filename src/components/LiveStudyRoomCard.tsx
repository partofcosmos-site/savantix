import React, { useState, useEffect } from 'react';
import { Phone, Video, PhoneOff, Copy, RefreshCw, ExternalLink, Users } from 'lucide-react';

interface LiveStudyRoomCardProps {
  onJoinCall?: () => void;
}

function sanitizeRoom(raw: string): string {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  return clean || 'savantix-focus-lobby';
}

export const LiveStudyRoomCard: React.FC<LiveStudyRoomCardProps> = ({ onJoinCall }) => {
  const [roomCode, setRoomCode] = useState<string>('savantix-focus-lobby');
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [callMode, setCallMode] = useState<'voice' | 'video' | null>(null);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    try {
      const urlRoom = new URLSearchParams(window.location.search).get('room');
      if (urlRoom) setRoomCode(sanitizeRoom(urlRoom));
    } catch {}
  }, []);

  const joinRoom = (withVideo: boolean) => {
    const slug = sanitizeRoom(roomCode);
    setRoomCode(slug);
    const jitsiName = `PartOfCosmosSavantix-${slug}`;
    const cfg = `#config.prejoinPageEnabled=false&config.startWithAudioMuted=false&config.startWithVideoMuted=${withVideo ? 'false' : 'true'}`;
    const url = `https://meet.jit.si/${encodeURIComponent(jitsiName)}${cfg}`;
    setActiveUrl(url);
    setCallMode(withVideo ? 'video' : 'voice');
    setStatus(`Connected to "${slug}" (${withVideo ? 'Video + Voice' : 'Voice Only'}).`);
    if (onJoinCall) onJoinCall();
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('room', slug);
      window.history.replaceState(null, '', u.toString());
    } catch {}
  };

  const leaveRoom = () => {
    setActiveUrl(null);
    setCallMode(null);
    setStatus('Left live study room.');
  };

  const createPrivateRoom = () => {
    const code = `study-${Math.random().toString(36).slice(2, 8)}`;
    setRoomCode(code);
    setStatus(`Created private room "${code}". Copy the invite link to study together.`);
  };

  const copyInvite = async () => {
    const slug = sanitizeRoom(roomCode);
    const invite = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(slug)}`;
    try {
      await navigator.clipboard.writeText(invite);
    } catch {}
    setStatus(`Copied room invite link for "${slug}".`);
  };

  return (
    <div className="bg-zinc-900/70 border border-zinc-800/80 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100 leading-tight">Live Study Call Rooms</h3>
            <p className="text-[11px] text-zinc-400">Real WebRTC voice, video &amp; screen share — zero signup.</p>
          </div>
        </div>
        {activeUrl && (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            LIVE · {callMode === 'video' ? 'Video' : 'Voice'}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value)}
          placeholder="Room name (e.g. olympiad-sprint)"
          aria-label="Study room name"
          className="flex-1 min-w-[160px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
        <button
          type="button"
          onClick={createPrivateRoom}
          className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700/60 flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>New Room</span>
        </button>
        <button
          type="button"
          onClick={copyInvite}
          className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700/60 flex items-center gap-1 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Invite</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => joinRoom(false)}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 cursor-pointer"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Join Voice Call</span>
        </button>
        <button
          type="button"
          onClick={() => joinRoom(true)}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-white text-zinc-950 flex items-center gap-1.5 cursor-pointer"
        >
          <Video className="w-3.5 h-3.5" />
          <span>Join Video Call</span>
        </button>
        {activeUrl && (
          <>
            <button
              type="button"
              onClick={leaveRoom}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700/60 flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Pop Out</span>
            </a>
          </>
        )}
      </div>

      {status && <div className="text-[11px] font-mono text-zinc-400">{status}</div>}

      {activeUrl && (
        <div className="w-full rounded-xl overflow-hidden border border-zinc-800 bg-black">
          <iframe
            src={activeUrl}
            title="Savantix Live Study Call Room"
            allow="camera; microphone; fullscreen; display-capture; autoplay"
            className="w-full h-[360px] border-0 block"
          />
        </div>
      )}
    </div>
  );
};
