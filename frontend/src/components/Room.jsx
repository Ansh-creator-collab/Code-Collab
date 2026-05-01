import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { io } from 'socket.io-client';
import Peer from 'simple-peer';
import { FiMic, FiMicOff, FiVideo, FiVideoOff, FiCopy } from 'react-icons/fi';

export default function Room({ theme, toggleTheme }) {
  const { roomId } = useParams();
  const [code, setCode] = useState('// Welcome to CodeCollab!\n');
  const [peers, setPeers] = useState([]);
  const [stream, setStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);

  const socketRef = useRef();
  const userVideo = useRef();
  const peersRef = useRef([]);

  useEffect(() => {
    socketRef.current = io('http://localhost:5000');
    
    // Get media stream
    navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((currentStream) => {
      setStream(currentStream);
      if (userVideo.current) {
        userVideo.current.srcObject = currentStream;
      }

      socketRef.current.emit('join_room', roomId);

      // WebRTC signaling
      socketRef.current.on('user_joined', ({ userId }) => {
        const peer = createPeer(userId, socketRef.current.id, currentStream);
        peersRef.current.push({ peerID: userId, peer });
        setPeers(peersRef.current.map(p => ({ ...p })));
      });

      socketRef.current.on('offer', payload => {
        const peer = addPeer(payload.offer, payload.senderId, currentStream);
        peersRef.current.push({ peerID: payload.senderId, peer });
        setPeers(peersRef.current.map(p => ({ ...p })));
      });

      socketRef.current.on('answer', payload => {
        const item = peersRef.current.find(p => p.peerID === payload.senderId);
        item.peer.signal(payload.answer);
      });

      socketRef.current.on('user_left', ({ userId }) => {
        const peerObj = peersRef.current.find(p => p.peerID === userId);
        if (peerObj) {
          peerObj.peer.destroy();
        }
        const newPeers = peersRef.current.filter(p => p.peerID !== userId);
        peersRef.current = newPeers;
        setPeers(newPeers);
      });
    }).catch(err => {
      console.error('Failed to get local stream', err);
      // Still join room for code editing even if media fails
      socketRef.current.emit('join_room', roomId);
    });

    // Code Sync
    socketRef.current.on('code_sync', (newCode) => {
      setCode(newCode);
    });

    return () => {
      if (stream) stream.getTracks().forEach(track => track.stop());
      socketRef.current.disconnect();
      peersRef.current.forEach(({ peer }) => peer.destroy());
    };
  }, [roomId]);

  const createPeer = (userToSignal, callerID, stream) => {
    const peer = new Peer({ initiator: true, trickle: false, stream });
    peer.on('signal', signal => {
      socketRef.current.emit('offer', { userToSignal, callerID, offer: signal });
    });
    return peer;
  };

  const addPeer = (incomingSignal, callerID, stream) => {
    const peer = new Peer({ initiator: false, trickle: false, stream });
    peer.on('signal', signal => {
      socketRef.current.emit('answer', { answer: signal, callerID });
    });
    peer.signal(incomingSignal);
    return peer;
  };

  const handleCodeChange = (value) => {
    setCode(value);
    socketRef.current.emit('code_change', { roomId, code: value });
  };

  const toggleMic = () => {
    if (stream) {
      stream.getAudioTracks()[0].enabled = !micOn;
      setMicOn(!micOn);
    }
  };

  const toggleVideo = () => {
    if (stream) {
      stream.getVideoTracks()[0].enabled = !videoOn;
      setVideoOn(!videoOn);
    }
  };

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    alert('Room ID copied!');
  };

  const getEditorTheme = () => {
    if (theme === 'light') return 'light';
    return 'vs-dark'; // default for both dark and ocean
  };

  return (
    <div style={{ display: 'flex', height: '100vh', flexDirection: 'column' }}>
      {/* Header */}
      <header className="glass-panel" style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        padding: '1rem 2rem',
        margin: '1rem',
        borderRadius: '12px'
      }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600' }}>CodeCollab</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Room: {roomId.substring(0, 8)}...</span>
          <button onClick={copyRoomId} className="btn btn-secondary" style={{ padding: '0.5rem' }}>
            <FiCopy /> Copy ID
          </button>
          <button onClick={toggleTheme} className="btn btn-secondary" style={{ padding: '0.5rem' }}>
            Theme: {theme}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div style={{ display: 'flex', flex: 1, padding: '0 1rem 1rem 1rem', gap: '1rem', overflow: 'hidden' }}>
        
        {/* Editor Area */}
        <div className="glass-panel" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.2)' }}>
            <span style={{ fontFamily: 'Fira Code', fontSize: '0.9rem' }}>main.js</span>
          </div>
          <div style={{ flex: 1 }}>
            <Editor
              height="100%"
              defaultLanguage="javascript"
              theme={getEditorTheme()}
              value={code}
              onChange={handleCodeChange}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: "'Fira Code', monospace",
                padding: { top: 16 },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
                cursorBlinking: 'smooth'
              }}
            />
          </div>
        </div>

        {/* Video Area */}
        <div className="glass-panel" style={{ 
          width: '300px', 
          display: 'flex', 
          flexDirection: 'column',
          padding: '1rem',
          gap: '1rem'
        }}>
          <h3 style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>Participants ({peers.length + 1})</h3>
          
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Local Video */}
            <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#000', flexShrink: 0 }}>
              <video 
                playsInline 
                muted 
                ref={userVideo} 
                autoPlay 
                style={{ width: '100%', height: 'auto', display: 'block' }} 
              />
              <div style={{ position: 'absolute', bottom: '8px', right: '8px', background: 'rgba(0,0,0,0.5)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>
                You
              </div>
            </div>

            {/* Remote Videos */}
            {peers.map((peerObj, index) => {
              return (
                <Video key={peerObj.peerID} peer={peerObj.peer} index={index} />
              );
            })}
          </div>

          {/* Controls */}
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', marginTop: 'auto' }}>
            <button 
              className={`btn ${micOn ? 'btn-secondary' : 'btn-primary'}`} 
              onClick={toggleMic}
              style={{ padding: '0.75rem', borderRadius: '50%' }}
            >
              {micOn ? <FiMic /> : <FiMicOff />}
            </button>
            <button 
              className={`btn ${videoOn ? 'btn-secondary' : 'btn-primary'}`} 
              onClick={toggleVideo}
              style={{ padding: '0.75rem', borderRadius: '50%' }}
            >
              {videoOn ? <FiVideo /> : <FiVideoOff />}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

const Video = ({ peer, index }) => {
  const ref = useRef();

  useEffect(() => {
    peer.on('stream', stream => {
      if (ref.current) {
        ref.current.srcObject = stream;
      }
    });

    peer.on('track', (track, stream) => {
      if (ref.current && !ref.current.srcObject) {
        ref.current.srcObject = stream;
      }
    });

    // Fallback if the stream was already emitted
    if (peer._remoteStreams && peer._remoteStreams[0] && ref.current) {
      ref.current.srcObject = peer._remoteStreams[0];
    }
  }, [peer]);

  return (
    <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#000', flexShrink: 0 }}>
      <video playsInline autoPlay ref={ref} style={{ width: '100%', height: 'auto', display: 'block' }} />
      <div style={{ position: 'absolute', bottom: '8px', right: '8px', background: 'rgba(0,0,0,0.5)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>
        Peer {index + 1}
      </div>
    </div>
  );
};
