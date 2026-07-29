import { 
  initDb, 
  getAllThreads, 
  getActiveThreads, 
  updateThreadStatus, 
  getThread,
  getPrinciple,
  addPrinciple,
  deletePrinciple,
  getPrinciplesByThread,
  addLog,
  getPrinciplesForReview,
  updatePrincipleReview,
  updatePrincipleContent,
  getAllPrinciples,
  createThread
} from '@/lib/db';
import { parseAndSliceInput, checkConflict, consultAI } from '@/lib/ai';

export async function GET() {
  try {
    await initDb();
    const threads = await getAllThreads();
    const activeThreads = await getActiveThreads();
    
    // Fetch principles and logs for each thread to display them on dashboard
    const threadsWithDetails = await Promise.all(
      threads.map(async (t) => {
        const principles = await getPrinciplesByThread(t.id);
        return {
          ...t,
          principles
        };
      })
    );

    const duePrinciples = await getPrinciplesForReview();

    return Response.json({
      success: true,
      threads: threadsWithDetails,
      activeCount: activeThreads.length,
      duePrinciples
    });
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await initDb();
    const body = await request.json();
    const { action, threadId, status, note } = body;

    // 1. Note Dump Action
    if (action === 'dump_note') {
      if (!note || note.trim() === '') {
        return Response.json({ success: false, error: 'Note content is empty' }, { status: 400 });
      }

      const existingThreads = await getAllThreads();
      const slicedItems = await parseAndSliceInput(note, existingThreads);
      const results = [];

      for (const item of slicedItems) {
        if (item.type === 'ignore') {
          results.push({
            type: 'ignore',
            message: `ℹ️ Diabaikan (tidak penting): "${item.content}"`
          });
          continue;
        }

        let thread = existingThreads.find(t => t.id === item.thread_id);
        const isNewThread = !thread;

        // If the AI has low confidence, or it's suggesting a new thread, intercept for user confirmation
        if ((isNewThread || item.confidence === 'low') && (item.type === 'principle' || item.type === 'log')) {
          results.push({
            type: 'confirm_mapping',
            thread_id: item.thread_id,
            new_thread_name: item.new_thread_name || `Thread: ${item.thread_id}`,
            content: item.content,
            item_type: item.type,
            is_new: isNewThread,
            message: isNewThread 
              ? `⚠️ AI mengusulkan Thread Baru: "${item.new_thread_name || item.thread_id}" untuk catatan Anda.`
              : `❓ AI ragu mengaitkan catatan ini ke thread "${thread?.name || item.thread_id}".`
          });
          continue; // Skip automatic DB entry, wait for user confirmation
        }

        if (item.type === 'focus_change') {
          const targetStatus = item.target_status || 'active';
          if (targetStatus === 'active') {
            const activeThreads = await getActiveThreads();
            if (activeThreads.length >= 3 && !activeThreads.some(t => t.id === item.thread_id)) {
              results.push({
                type: 'error',
                message: `🚫 RAM Penuh! Gagal memfokuskan thread "${thread?.name || item.thread_id}". Nonaktifkan thread aktif lain terlebih dahulu.`
              });
            } else {
              if (thread) {
                await updateThreadStatus(item.thread_id, 'active');
                results.push({
                  type: 'focus_change',
                  message: `🔥 Thread "${thread.name}" berhasil diaktifkan!`
                });
              }
            }
          } else {
            if (thread) {
              await updateThreadStatus(item.thread_id, 'cold');
              results.push({
                type: 'focus_change',
                message: `❄️ Thread "${thread.name}" dinonaktifkan.`
              });
            }
          }
        } else if (item.type === 'log') {
          await addLog(item.thread_id, item.content);
          results.push({
            type: 'log',
            message: `✅ Progress dicatat ke "${thread.name}": "${item.content}"`
          });
        } else {
          // Check conflict
          const existingPrinciples = await getPrinciplesByThread(item.thread_id);
          const check = await checkConflict(item.content, existingPrinciples);
          
          if (check.conflict) {
            if (check.is_duplicate) {
              results.push({
                type: 'ignore',
                message: `ℹ️ Duplikat terdeteksi (Prinsip sudah ada), otomatis dilewati.`
              });
              continue;
            }
            const existingItem = existingPrinciples.find(p => p.id === check.existing_id);
            results.push({
              type: 'conflict',
              thread_id: item.thread_id,
              thread_name: thread.name,
              content: item.content,
              existing_id: check.existing_id,
              existing_content: existingItem ? existingItem.content : 'Isi prinsip lama tidak ditemukan',
              reason: check.reason,
              message: `⚠️ Tabrakan prinsip pada "${thread.name}"!`
            });
          } else {
            await addPrinciple(item.thread_id, item.content);
            results.push({
              type: 'principle',
              message: `💡 Prinsip baru disimpan ke "${thread.name}": "${item.content}"`
            });
          }
        }
      }

      return Response.json({ success: true, results });
    }

    // 2. Toggle Thread Status Action
    if (action === 'toggle_status') {
      const thread = await getThread(threadId);
      if (!thread) {
        return Response.json({ success: false, error: 'Thread not found' }, { status: 404 });
      }

      if (status === 'active') {
        const activeThreads = await getActiveThreads();
        if (activeThreads.length >= 3) {
          return Response.json({
            success: false,
            error: '🚫 RAM Penuh! Maksimal hanya boleh ada 3 thread aktif.'
          }, { status: 400 });
        }
      }

      await updateThreadStatus(threadId, status);
      return Response.json({ success: true, message: `Status thread ${thread.name} diubah ke ${status}.` });
    }

    // 2.5. Add Log Action (Bypass AI)
    if (action === 'add_log') {
      const { threadId, content } = body;
      await addLog(threadId, content);
      return Response.json({ success: true, message: 'Progress log berhasil dicatat.' });
    }

    // 3. Resolve Conflict Action
    if (action === 'resolve_conflict') {
      const { resolution, threadId, content, existingId } = body;
      if (resolution === 'replace') {
        if (existingId) {
          await deletePrinciple(existingId);
        }
        await addPrinciple(threadId, content);
        return Response.json({ success: true, message: 'Prinsip lama diganti dengan prinsip baru.' });
      }
      // If skip, we do nothing
      return Response.json({ success: true, message: 'Prinsip baru dilewati / diabaikan.' });
    }

    // 4. Confirm Item Mapping Action
    if (action === 'confirm_item') {
      const { threadId, content, itemType, isNew, newThreadName } = body;
      
      if (isNew) {
        // Create the new thread as quarantined sandbox
        await createThread(threadId, newThreadName, 'sandbox', 7);
      }

      if (itemType === 'log') {
        await addLog(threadId, content);
        return Response.json({ success: true, message: `Progress dicatat ke "${newThreadName || threadId}"` });
      } else {
        await addPrinciple(threadId, content);
        return Response.json({ success: true, message: `Prinsip disimpan ke "${newThreadName || threadId}"` });
      }
    }

    // 5. Review Principle Action
    if (action === 'review_principle') {
      const { id, intervalDays } = body;
      await updatePrincipleReview(id, intervalDays);
      return Response.json({ success: true, message: 'Kemajuan review berhasil disimpan.' });
    }

    // 6. Delete Principle Action
    if (action === 'delete_principle') {
      const { id } = body;
      await deletePrinciple(id);
      return Response.json({ success: true, message: 'Prinsip berhasil dihapus.' });
    }

    // 7. Move Principle to Log Action
    if (action === 'move_to_log') {
      const { id } = body;
      const principle = await getPrinciple(id);
      if (!principle) {
        return Response.json({ success: false, error: 'Prinsip tidak ditemukan.' }, { status: 404 });
      }
      await addLog(principle.thread_id, principle.content);
      await deletePrinciple(id);
      return Response.json({ success: true, message: 'Prinsip berhasil dipindahkan ke Log Progress.' });
    }

    // 9. AI Consultation Action (Ask OS Otak)
    if (action === 'ask_consult') {
      const { query } = body;
      if (!query || query.trim() === '') {
        return Response.json({ success: false, error: 'Query is empty' }, { status: 400 });
      }
      const allPrinciples = await getAllPrinciples();
      const answer = await consultAI(query, allPrinciples);
      return Response.json({ success: true, answer });
    }

    return Response.json({ success: false, error: 'Invalid action' }, { status: 400 });

  } catch (error) {
    console.error('Error processing dashboard POST action:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}
