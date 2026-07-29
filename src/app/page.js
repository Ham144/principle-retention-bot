'use client';

import { useState, useEffect } from 'react';

export default function Home() {
  const [threads, setThreads] = useState([]);
  const [activeCount, setActiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  
  const [noteText, setNoteText] = useState('');
  const [dumpLoading, setDumpLoading] = useState(false);
  const [feedbacks, setFeedbacks] = useState([]);
  const [pendingConflict, setPendingConflict] = useState(null);
  const [pendingConfirmations, setPendingConfirmations] = useState([]);
  const [duePrinciples, setDuePrinciples] = useState([]);
  const [editingPrincipleId, setEditingPrincipleId] = useState(null);
  const [editingContent, setEditingContent] = useState('');
  const [activeReviewThreadId, setActiveReviewThreadId] = useState(null);

  const [consultQuery, setConsultQuery] = useState('');
  const [consultAnswer, setConsultAnswer] = useState('');
  const [consultLoading, setConsultLoading] = useState(false);

  const [isDirectLog, setIsDirectLog] = useState(false);
  const [directLogThreadId, setDirectLogThreadId] = useState('');

  // Set document title
  useEffect(() => {
    document.title = '🧠 OS Otak: RAM Manager';
    loadData();
  }, []);

  async function handleAskConsult(e) {
    e.preventDefault();
    if (consultLoading || !consultQuery.trim()) return;

    setConsultLoading(true);
    setConsultAnswer('');
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ask_consult',
          query: consultQuery
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setConsultAnswer(data.answer);
      } else {
        setConsultAnswer(`❌ Gagal: ${data.error || 'Kesalahan Server'}`);
      }
    } catch (e) {
      console.error(e);
      setConsultAnswer('❌ Kesalahan koneksi.');
    } finally {
      setConsultLoading(false);
    }
  }

  // Auto-close review panel when no due principles are left in active review thread
  useEffect(() => {
    if (activeReviewThreadId) {
      const remaining = duePrinciples.filter(p => p.thread_id === activeReviewThreadId);
      if (remaining.length === 0) {
        setActiveReviewThreadId(null);
      }
    }
  }, [duePrinciples, activeReviewThreadId]);

  async function loadData() {
    try {
      const res = await fetch('/api/dashboard');
      const data = await res.json();
      if (data.success) {
        setThreads(data.threads);
        setActiveCount(data.activeCount);
        setDuePrinciples(data.duePrinciples || []);
        if (data.threads && data.threads.length > 0) {
          const activeOrFirst = data.threads.find(t => t.status === 'active') || data.threads[0];
          setDirectLogThreadId(prev => prev || activeOrFirst.id);
        }
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Gagal memuat data dari database.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmItem(index, chosenThreadId, newThreadName) {
    const item = pendingConfirmations[index];
    const isNew = chosenThreadId === 'NEW_THREAD';
    const finalThreadId = isNew ? item.thread_id : chosenThreadId;
    
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm_item',
          threadId: finalThreadId,
          content: item.content,
          itemType: item.item_type,
          isNew: isNew,
          newThreadName: isNew ? (newThreadName || item.new_thread_name) : ''
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addFeedback('success', data.message);
        setPendingConfirmations(prev => prev.filter((_, idx) => idx !== index));
        loadData();
      } else {
        addFeedback('error', data.error || 'Gagal menyimpan konfirmasi.');
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Kesalahan koneksi saat menyimpan konfirmasi.');
    }
  }

  function handleSkipConfirmation(index) {
    setPendingConfirmations(prev => prev.filter((_, idx) => idx !== index));
    addFeedback('success', 'Prinsip/log diabaikan.');
  }

  async function handleReviewPrinciple(id, currentInterval) {
    const nextInterval = currentInterval === 0 ? 1 : currentInterval * 2;
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'review_principle',
          id,
          intervalDays: nextInterval
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addFeedback('success', `Prinsip diulas! Jeda review berikutnya diset ke ${nextInterval} hari.`);
        loadData();
      } else {
        addFeedback('error', data.error || 'Gagal menyimpan ulasan.');
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Kesalahan koneksi saat menyimpan ulasan.');
    }
  }

  async function handleDeletePrinciple(id) {
    if (!confirm('Apakah Anda yakin ingin menghapus prinsip ini secara permanen?')) return;
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_principle',
          id
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addFeedback('success', 'Prinsip berhasil dihapus.');
        loadData();
      } else {
        addFeedback('error', data.error || 'Gagal menghapus prinsip.');
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Kesalahan koneksi saat menghapus prinsip.');
    }
  }



  async function handleSaveEdit(id) {
    if (!editingContent.trim()) return;
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit_principle',
          id,
          content: editingContent
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addFeedback('success', 'Prinsip berhasil diperbarui.');
        setEditingPrincipleId(null);
        setEditingContent('');
        loadData();
      } else {
        addFeedback('error', data.error || 'Gagal mengedit prinsip.');
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Kesalahan koneksi saat mengedit prinsip.');
    }
  }

  function addFeedback(type, text, data = null) {
    setFeedbacks(prev => [{ type, text, data, id: `${Date.now()}-${Math.random()}` }, ...prev]);
  }

  async function toggleStatus(threadId, currentStatus) {
    const targetStatus = currentStatus === 'active' ? 'cold' : 'active';
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_status',
          threadId,
          status: targetStatus
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addFeedback('success', data.message || `Status thread berhasil diubah.`);
        loadData();
      } else {
        addFeedback('error', data.error || 'Gagal mengubah status thread.');
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Kesalahan koneksi saat mengubah status.');
    }
  }

  async function handleDumpNote(e) {
    e.preventDefault();
    if (dumpLoading || !noteText.trim()) return;

    const noteToSend = noteText;
    setNoteText(''); // Instantly clear input to block double-clicks
    setDumpLoading(true);
    try {
      if (isDirectLog) {
        const res = await fetch('/api/dashboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'add_log',
            threadId: directLogThreadId,
            content: noteToSend
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          addFeedback('success', `Progress log berhasil dicatat.`);
          setIsDirectLog(false);
          loadData();
        } else {
          setNoteText(noteToSend);
          addFeedback('error', data.error || 'Gagal menyimpan log.');
        }
      } else {
        const res = await fetch('/api/dashboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'dump_note',
            note: noteToSend
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
        // Process AI parsing results
        const newConfirms = [];
        data.results.forEach(resItem => {
          if (resItem.type === 'conflict') {
            addFeedback('conflict', resItem.message, resItem);
            setPendingConflict(resItem);
          } else if (resItem.type === 'confirm_mapping') {
            addFeedback('conflict', resItem.message, resItem);
            newConfirms.push(resItem);
          } else if (resItem.type === 'error') {
            addFeedback('error', resItem.message);
          } else {
            addFeedback(resItem.type, resItem.message);
          }
        });
        
        if (newConfirms.length > 0) {
          setPendingConfirmations(prev => [...prev, ...newConfirms]);
        }
        
        loadData();
      } else {
        setNoteText(noteToSend); // Restore text on failure
        addFeedback('error', data.error || 'Gagal mengolah catatan.');
      }
    } catch (e) {
      console.error(e);
      setNoteText(noteToSend); // Restore text on failure
      addFeedback('error', 'Kesalahan koneksi saat mengirim catatan.');
    } finally {
      setDumpLoading(false);
    }
  }

  async function resolveConflict(resolution) {
    if (!pendingConflict) return;
    
    try {
      const res = await fetch('/api/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_conflict',
          resolution,
          threadId: pendingConflict.thread_id,
          content: pendingConflict.content,
          existingId: pendingConflict.existing_id
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addFeedback('success', data.message);
        setPendingConflict(null);
        loadData();
      } else {
        addFeedback('error', data.error || 'Gagal menyelesaikan tabrakan.');
      }
    } catch (e) {
      console.error(e);
      addFeedback('error', 'Kesalahan koneksi saat menyelesaikan tabrakan.');
    }
  }

  const activeThreads = threads.filter(t => t.status === 'active');
  const coldThreads = threads.filter(t => t.status === 'cold');
  const sandboxThreads = threads.filter(t => t.status === 'sandbox');

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '80vh', gap: '1rem' }}>
        <div style={{
          width: '40px',
          height: '40px',
          borderRadius: '50%',
          border: '3px solid rgba(168, 85, 247, 0.1)',
          borderTopColor: 'var(--color-active)',
          animation: 'spin 1s linear infinite'
        }}></div>
        <p style={{ fontSize: '1.1rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Loading RAM Manager...</p>
        <style dangerouslySetInnerHTML={{__html: `
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
        `}} />
      </div>
    );
  }

  return (
    <div className="container">
      {/* Header */}
      <header>
        <div className="logo-section">
          <h1>🧠 OS Otak: RAM Manager</h1>
          <p>Sistem Pencegah Shiny Object Syndrome & Spaced Retention Engine</p>
        </div>
        <div className="os-stats">
          <div className="stat-badge" id="stat-active-badge">
            <span className="indicator"></span>
            🔥 {activeCount}/3 Active Slots
          </div>
          <div className="stat-badge cold" id="stat-cold-badge">
            <span className="indicator"></span>
            ❄️ {coldThreads.length} On-Demand
          </div>
        </div>
      </header>

      {/* Conflict Resolution Modal Panel */}
      {pendingConflict && (
        <div style={{
          background: 'rgba(245, 158, 11, 0.1)',
          border: '1px solid var(--color-sandbox)',
          borderRadius: '12px',
          padding: '1.5rem',
          marginBottom: '2rem',
          backdropFilter: 'var(--glass-blur)'
        }}>
          <h3 style={{ color: 'var(--color-sandbox)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            ⚠️ Tabrakan Prinsip Terdeteksi!
          </h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            AI mendeteksi prinsip baru bertentangan dengan prinsip lama pada thread <strong>{pendingConflict.thread_name}</strong>.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', marginBottom: '1rem', background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px' }}>
            <div>
              <strong style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>PRINSIP BARU:</strong>
              <p style={{ fontSize: '0.9rem', marginTop: '0.25rem', fontWeight: '500' }}>"{pendingConflict.content}"</p>
            </div>
            <div>
              <strong style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>PRINSIP LAMA (ID {pendingConflict.existing_id}):</strong>
              <p style={{ fontSize: '0.9rem', marginTop: '0.25rem', color: 'var(--text-secondary)' }}>"{pendingConflict.existing_content}"</p>
            </div>
            <div>
              <strong style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ALASAN TABRAKAN:</strong>
              <p style={{ fontSize: '0.9rem', marginTop: '0.25rem', color: 'var(--color-sandbox)' }}>{pendingConflict.reason}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '1rem', maxWidth: '300px' }}>
            <button className="btn btn-primary" onClick={() => resolveConflict('replace')}>Ganti (Replace)</button>
            <button className="btn btn-secondary" onClick={() => resolveConflict('skip')}>Abaikan (Skip)</button>
          </div>
        </div>
      )}

      {/* Pending Confirmations Panel */}
      {pendingConfirmations.length > 0 && (
        <div style={{
          background: 'rgba(6, 182, 212, 0.1)',
          border: '1px solid var(--color-cold)',
          borderRadius: '12px',
          padding: '1.5rem',
          marginBottom: '2rem',
          backdropFilter: 'var(--glass-blur)'
        }}>
          <h3 style={{ color: 'var(--color-cold)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            ❓ Konfirmasi Penempatan Poin (AI Butuh Bantuanmu)
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {pendingConfirmations.map((item, index) => (
              <div key={index} style={{ background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px', borderLeft: '3px solid var(--color-cold)' }}>
                <p style={{ fontSize: '0.95rem', fontWeight: 500, marginBottom: '0.75rem' }}>"{item.content}"</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Kaitkan ke Thread:</span>
                    <select 
                      id={`select-thread-${index}`}
                      defaultValue={item.is_new ? 'NEW_THREAD' : item.thread_id}
                      style={{ background: '#18181b', border: '1px solid var(--card-border)', borderRadius: '4px', color: 'var(--text-primary)', padding: '0.25rem 0.5rem' }}
                      onChange={(e) => {
                        const inputEl = document.getElementById(`new-thread-input-div-${index}`);
                        if (inputEl) {
                          inputEl.style.display = e.target.value === 'NEW_THREAD' ? 'block' : 'none';
                        }
                      }}
                    >
                      {item.is_new && (
                        <option value="NEW_THREAD">🆕 Thread Baru: {item.new_thread_name}</option>
                      )}
                      {threads.map(t => (
                        <option key={t.id} value={t.id}>{t.name} ({t.status})</option>
                      ))}
                      {!item.is_new && (
                        <option value="NEW_THREAD">🆕 Buat Thread Baru Kustom</option>
                      )}
                    </select>
                  </div>
                  
                  <div id={`new-thread-input-div-${index}`} style={{ display: item.is_new ? 'block' : 'none' }}>
                    <span style={{ color: 'var(--text-secondary)', marginRight: '0.5rem' }}>Nama Thread Baru:</span>
                    <input 
                      type="text" 
                      id={`new-thread-name-${index}`}
                      defaultValue={item.new_thread_name}
                      style={{ background: '#18181b', border: '1px solid var(--card-border)', borderRadius: '4px', color: 'var(--text-primary)', padding: '0.25rem 0.5rem', fontSize: '0.85rem' }}
                    />
                  </div>

                  <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                    <button 
                      className="btn btn-primary" 
                      style={{ width: 'auto', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                      onClick={() => {
                        const selectEl = document.getElementById(`select-thread-${index}`);
                        const inputEl = document.getElementById(`new-thread-name-${index}`);
                        handleConfirmItem(index, selectEl.value, inputEl ? inputEl.value : '');
                      }}
                    >
                      Simpan
                    </button>
                    <button 
                      className="btn btn-secondary" 
                      style={{ width: 'auto', padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                      onClick={() => handleSkipConfirmation(index)}
                    >
                      Abaikan
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="dashboard-grid">
        {/* Left Column - Active Thread Cards */}
        <div className="threads-section">
          <h2>🔥 Active Threads (Pilar Utama)</h2>
          <div className="thread-cards-grid">
            {activeThreads.map(t => (
              <div key={t.id} className="thread-card">
                <div>
                  <div className="thread-card-header">
                    <span className="thread-title">{t.name}</span>
                    <span className="thread-badge active">Active</span>
                  </div>
                  {(() => {
                    const threadDuePrinciples = duePrinciples.filter(p => p.thread_id === t.id);
                    const currentDue = threadDuePrinciples[0];
                    const isReviewing = activeReviewThreadId === t.id && currentDue;
                    const isEditingThis = currentDue && editingPrincipleId === currentDue.id;

                    if (isReviewing) {
                      return (
                        <div style={{ background: 'rgba(168, 85, 247, 0.1)', border: '1px solid var(--color-active)', borderRadius: '8px', padding: '0.75rem', marginTop: '0.5rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                            <strong>ULAS PRINSIP ({threadDuePrinciples.length} sisa)</strong>
                            <span>Jeda: {currentDue.interval_days} hari</span>
                          </div>

                          {isEditingThis ? (
                            <div>
                              <textarea
                                style={{
                                  width: '100%',
                                  minHeight: '60px',
                                  background: '#121214',
                                  border: '1px solid var(--color-active)',
                                  borderRadius: '4px',
                                  color: 'var(--text-primary)',
                                  padding: '0.5rem',
                                  fontSize: '0.8rem',
                                  fontFamily: 'inherit',
                                  resize: 'vertical'
                                }}
                                value={editingContent}
                                onChange={(e) => setEditingContent(e.target.value)}
                              />
                              <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.25rem' }}>
                                <button className="btn btn-primary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', width: 'auto' }} onClick={() => handleSaveEdit(currentDue.id)}>Simpan</button>
                                <button className="btn btn-secondary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', width: 'auto' }} onClick={() => setEditingPrincipleId(null)}>Batal</button>
                              </div>
                            </div>
                          ) : (
                            <p style={{ fontSize: '0.85rem', lineHeight: '1.4', whiteSpace: 'pre-wrap', marginBottom: '0.75rem' }}>
                              {currentDue.content}
                            </p>
                          )}

                          {!isEditingThis && (
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <button 
                                className="btn btn-primary" 
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', flex: 1, background: 'var(--color-active)' }}
                                onClick={() => handleReviewPrinciple(currentDue.id, currentDue.interval_days)}
                              >
                                ✅ Paham ({currentDue.interval_days === 0 ? '1' : currentDue.interval_days * 2}d)
                              </button>
                              <button 
                                className="btn btn-secondary" 
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto' }}
                                onClick={() => {
                                  setEditingPrincipleId(currentDue.id);
                                  setEditingContent(currentDue.content);
                                }}
                              >
                                ✏️ Edit
                              </button>
                              <button 
                                className="btn btn-secondary" 
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto', color: 'var(--color-error)' }}
                                onClick={() => handleDeletePrinciple(currentDue.id)}
                              >
                                🗑️ Hapus
                              </button>
                              <button 
                                className="btn btn-secondary" 
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto' }}
                                onClick={() => setActiveReviewThreadId(null)}
                              >
                                Batal
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <>
                        <ul className="thread-principles-list">
                          {t.principles.length === 0 ? (
                            <li style={{ color: 'var(--text-muted)', listStyle: 'none', paddingLeft: 0 }}>Belum ada prinsip tersimpan. Dump catatan untuk mengisinya.</li>
                          ) : (
                            t.principles.slice(0, 3).map(p => (
                              <li key={p.id} style={{ whiteSpace: 'pre-wrap' }}>{p.content}</li>
                            ))
                          )}
                          {t.principles.length > 3 && (
                            <li style={{ listStyle: 'none', color: 'var(--color-active)', fontWeight: 'bold' }}>
                              + {t.principles.length - 3} prinsip lainnya
                            </li>
                          )}
                        </ul>
                        {threadDuePrinciples.length > 0 && (
                          <button 
                            className="btn btn-primary" 
                            style={{ background: 'rgba(168, 85, 247, 0.2)', border: '1px solid var(--color-active)', color: '#f4f4f5', padding: '0.4rem', fontSize: '0.8rem', marginTop: '0.5rem', width: '100%' }}
                            onClick={() => {
                              setActiveReviewThreadId(t.id);
                              setEditingPrincipleId(null);
                            }}
                          >
                            🧠 Ulas {threadDuePrinciples.length} Prinsip
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div className="thread-card-actions" style={{ marginTop: '1rem' }}>
                  <button 
                    className="btn btn-secondary" 
                    id={`toggle-cold-${t.id}`}
                    onClick={() => toggleStatus(t.id, 'active')}
                  >
                    Move to On-Demand
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Standby / Cold Threads List */}
          <h2 style={{ marginTop: '2rem' }}>❄️ Cold & Sandbox Threads (On-Demand / Quarantine)</h2>
          {[...coldThreads, ...sandboxThreads].length === 0 ? (
            <p style={{ color: 'var(--text-muted)', background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '16px', padding: '1.5rem', textAlign: 'center' }}>
              Tidak ada thread pasif.
            </p>
          ) : (
            <div className="thread-cards-grid">
              {[...coldThreads, ...sandboxThreads].map(t => (
                <div key={t.id} className={`thread-card ${t.status}`} style={{ border: `1px solid var(--card-border)` }}>
                  <div>
                    <div className="thread-card-header" style={{ marginBottom: '0.5rem' }}>
                      <span className="thread-title">{t.name}</span>
                      <span className={`thread-badge ${t.status}`} style={{
                        background: t.status === 'sandbox' ? 'var(--color-sandbox-bg)' : 'var(--color-cold-bg)',
                        color: t.status === 'sandbox' ? 'var(--color-sandbox)' : 'var(--color-cold)',
                        border: `1px solid var(--color-${t.status === 'sandbox' ? 'sandbox' : 'cold'})`,
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: '600'
                      }}>
                        {t.status === 'sandbox' ? 'Quarantine' : 'On-Demand'}
                      </span>
                    </div>

                    {t.status === 'sandbox' && t.quarantine_until && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-sandbox)', marginBottom: '0.75rem', fontWeight: 500 }}>
                        ⏳ Karantina SOS: {Math.max(0, Math.ceil((new Date(t.quarantine_until) - new Date()) / (1000 * 60 * 60 * 24)))} hari sisa
                      </div>
                    )}

                    {(() => {
                      const threadDuePrinciples = duePrinciples.filter(p => p.thread_id === t.id);
                      const currentDue = threadDuePrinciples[0];
                      const isReviewing = activeReviewThreadId === t.id && currentDue;
                      const isEditingThis = currentDue && editingPrincipleId === currentDue.id;

                      if (isReviewing) {
                        return (
                          <div style={{ background: 'rgba(6, 182, 212, 0.1)', border: '1px solid var(--color-cold)', borderRadius: '8px', padding: '0.75rem', marginTop: '0.5rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                              <strong>ULAS PRINSIP ({threadDuePrinciples.length} sisa)</strong>
                              <span>Jeda: {currentDue.interval_days} hari</span>
                            </div>

                            {isEditingThis ? (
                              <div>
                                <textarea
                                  style={{
                                    width: '100%',
                                    minHeight: '60px',
                                    background: '#121214',
                                    border: '1px solid var(--color-cold)',
                                    borderRadius: '4px',
                                    color: 'var(--text-primary)',
                                    padding: '0.5rem',
                                    fontSize: '0.8rem',
                                    fontFamily: 'inherit',
                                    resize: 'vertical'
                                  }}
                                  value={editingContent}
                                  onChange={(e) => setEditingContent(e.target.value)}
                                />
                                <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.25rem' }}>
                                  <button className="btn btn-primary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', width: 'auto' }} onClick={() => handleSaveEdit(currentDue.id)}>Simpan</button>
                                  <button className="btn btn-secondary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', width: 'auto' }} onClick={() => setEditingPrincipleId(null)}>Batal</button>
                                </div>
                              </div>
                            ) : (
                              <p style={{ fontSize: '0.85rem', lineHeight: '1.4', whiteSpace: 'pre-wrap', marginBottom: '0.75rem' }}>
                                {currentDue.content}
                              </p>
                            )}

                            {!isEditingThis && (
                              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                <button 
                                  className="btn btn-primary" 
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', flex: 1, background: 'var(--color-cold)' }}
                                  onClick={() => handleReviewPrinciple(currentDue.id, currentDue.interval_days)}
                                >
                                  ✅ Paham ({currentDue.interval_days === 0 ? '1' : currentDue.interval_days * 2}d)
                                </button>
                                <button 
                                  className="btn btn-secondary" 
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto' }}
                                  onClick={() => {
                                    setEditingPrincipleId(currentDue.id);
                                    setEditingContent(currentDue.content);
                                  }}
                                >
                                  ✏️ Edit
                                </button>
                                <button 
                                  className="btn btn-secondary" 
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto', color: 'var(--color-error)' }}
                                  onClick={() => handleDeletePrinciple(currentDue.id)}
                                >
                                  🗑️ Hapus
                                </button>
                                <button 
                                  className="btn btn-secondary" 
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto' }}
                                  onClick={() => setActiveReviewThreadId(null)}
                                >
                                  Batal
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      }

                      return (
                        <>
                          <ul className="thread-principles-list">
                            {t.principles.length === 0 ? (
                              <li style={{ color: 'var(--text-muted)', listStyle: 'none', paddingLeft: 0, fontSize: '0.85rem' }}>Belum ada prinsip tersimpan.</li>
                            ) : (
                              t.principles.slice(0, 3).map(p => (
                                <li key={p.id} style={{ whiteSpace: 'pre-wrap', fontSize: '0.85rem' }}>{p.content}</li>
                              ))
                            )}
                            {t.principles.length > 3 && (
                              <li style={{ listStyle: 'none', color: 'var(--color-cold)', fontWeight: 'bold', fontSize: '0.85rem' }}>
                                + {t.principles.length - 3} prinsip lainnya
                              </li>
                            )}
                          </ul>
                          {threadDuePrinciples.length > 0 && (
                            <button 
                              className="btn btn-primary" 
                              style={{ background: 'rgba(6, 182, 212, 0.2)', border: '1px solid var(--color-cold)', color: '#f4f4f5', padding: '0.4rem', fontSize: '0.8rem', marginTop: '0.5rem', width: '100%' }}
                              onClick={() => {
                                setActiveReviewThreadId(t.id);
                                setEditingPrincipleId(null);
                              }}
                            >
                              🧠 Ulas {threadDuePrinciples.length} Prinsip
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="thread-card-actions" style={{ marginTop: '1rem' }}>
                    <button 
                      className="btn btn-outline-cold" 
                      disabled={t.status === 'sandbox'}
                      style={{ width: '100%', fontSize: '0.8rem', padding: '0.4rem' }}
                      onClick={() => toggleStatus(t.id, t.status)}
                    >
                      Fokus / Aktifkan
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column - Input Area & Logging Feedback */}
        <div className="sidebar">
          {/* Note Input Panel */}
          <div className="sidebar-panel">
            <h3>📝 Catatan Riset / Dump Ide</h3>
            <form onSubmit={handleDumpNote}>
              <div className="form-group" style={{ marginBottom: '0.5rem' }}>
                <textarea 
                  id="note-textarea"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={isDirectLog ? "Ketik catatan progress cepat di sini (misal: budget naik, target tercapai)..." : "Paste riset mentah berisi fakta/ide di sini. AI akan memecah, mencocokkan thread, dan memperingatkan jika ada benturan strategi..."}
                  disabled={dumpLoading}
                  style={{ minHeight: isDirectLog ? '80px' : '120px' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.75rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <input 
                  type="checkbox" 
                  id="is-log-checkbox"
                  checked={isDirectLog} 
                  onChange={(e) => setIsDirectLog(e.target.checked)} 
                  style={{ width: 'auto', cursor: 'pointer' }}
                />
                <label htmlFor="is-log-checkbox" style={{ cursor: 'pointer', userSelect: 'none' }}>Bypass AI: Simpan sebagai Progress Log</label>
              </div>

              {isDirectLog && (
                <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem', fontWeight: 500 }}>Target Thread:</label>
                  <select
                    style={{
                      width: '100%',
                      background: '#18181b',
                      border: '1px solid var(--card-border)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      padding: '0.4rem',
                      fontSize: '0.85rem'
                    }}
                    value={directLogThreadId}
                    onChange={(e) => setDirectLogThreadId(e.target.value)}
                  >
                    {threads.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.status === 'sandbox' ? 'Quarantine' : t.status === 'cold' ? 'Standby' : 'Active'})</option>
                    ))}
                  </select>
                </div>
              )}

              <button 
                type="submit" 
                id="submit-note-btn"
                className="btn btn-primary" 
                disabled={dumpLoading || !noteText.trim()}
              >
                {dumpLoading ? 'Memproses...' : isDirectLog ? 'Simpan Progress Log' : 'Kirim Catatan'}
              </button>
            </form>
          </div>

          {/* AI Consultation Panel */}
          <div className="sidebar-panel">
            <h3>💬 Tanya OS Otak (AI Consult)</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              Tanyakan dilema/saran bisnis. AI akan menyintesis jawaban yang 100% selaras dengan prinsip-prinsip kustom OS Otakmu.
            </p>
            <form onSubmit={handleAskConsult}>
              <div className="form-group" style={{ marginBottom: '0.5rem' }}>
                <input 
                  type="text"
                  style={{
                    width: '100%',
                    background: '#18181b',
                    border: '1px solid var(--card-border)',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    padding: '0.5rem',
                    fontSize: '0.85rem'
                  }}
                  value={consultQuery}
                  onChange={(e) => setConsultQuery(e.target.value)}
                  placeholder="Misal: cara scale meta ads dropship?"
                  disabled={consultLoading}
                />
              </div>
              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ width: '100%', background: 'var(--color-cold)', borderColor: 'var(--color-cold)', color: '#09090b', fontWeight: 'bold' }}
                disabled={consultLoading || !consultQuery.trim()}
              >
                {consultLoading ? 'Berdiskusi dengan AI...' : 'Tanya OS Otak'}
              </button>
            </form>

            {consultAnswer && (
              <div style={{
                marginTop: '0.75rem',
                background: 'rgba(0, 0, 0, 0.3)',
                border: '1px solid var(--card-border)',
                borderRadius: '8px',
                padding: '0.75rem',
                maxHeight: '180px',
                overflowY: 'auto',
                fontSize: '0.8rem',
                lineHeight: '1.4',
                whiteSpace: 'pre-wrap',
                color: 'var(--text-primary)'
              }}>
                {consultAnswer}
              </div>
            )}
          </div>

          {/* Activity Log Feed */}
          <div className="sidebar-panel" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
            <h3>🔔 Alur Feedback AI</h3>
            <div className="feedback-list">
              {feedbacks.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Belum ada log aktif.</p>
              ) : (
                feedbacks.map(f => (
                  <div key={f.id} className={`feedback-item ${f.type}`}>
                    <strong>{f.type.toUpperCase()}:</strong> {f.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
