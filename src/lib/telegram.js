import { Telegraf, Markup } from 'telegraf';
import {
  initDb,
  getActiveThreads,
  getAllThreads,
  getThread,
  createThread,
  updateThreadStatus,
  getPrinciple,
  addPrinciple,
  getPrinciplesByThread,
  getPrinciplesForReview,
  updatePrincipleReview,
  updatePrincipleContent,
  getAllPrinciples,
  deletePrinciple,
  addLog,
  getLogsByThread,
  getBotState,
  setBotState
} from './db.js';
import {
  parseAndSliceInput,
  checkConflict,
  summarizeContext,
  consultAI
} from './ai.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const authorizedUserId = process.env.AUTHORIZED_USER_ID 
  ? parseInt(process.env.AUTHORIZED_USER_ID) 
  : null;

if (!token) {
  console.warn('Warning: TELEGRAM_BOT_TOKEN is not set in env variables. Mock token will be used.');
}

export const bot = new Telegraf(token || 'mock-token-only');

// Security middleware
bot.use((ctx, next) => {
  if (authorizedUserId && ctx.from && ctx.from.id !== authorizedUserId) {
    console.warn(`Unauthorized access attempt by user ID: ${ctx.from.id} (${ctx.from.username})`);
    return ctx.reply('⛔ Akses ditolak. Bot ini dikunci untuk satu pengguna khusus.');
  }
  return next();
});

// Help command
bot.help((ctx) => {
  return ctx.reply(
    `🧠 *Prinsip Retention & Context Paging Bot*\n\n` +
    `Bot ini dirancang khusus untuk mengelola kapasitas mental kognitifmu (RAM otak).\n\n` +
    `*Perintah Utama:*\n` +
    `• /threads - List semua thread (Active & Cold)\n` +
    `• /focus - Kelola 3 thread aktif (Hype)\n` +
    `• /load <id-thread> - Panggil context cheat-sheet thread\n` +
    `• /log <id-thread> <catatan> - Catat progress cepat\n` +
    `• /review - Ulas prinsip secara interaktif (Active & Cold)\n` +
    `• /tanya <pertanyaan> - Tanya OS Otak AI (selaras dengan prinsipmu)\n` +
    `• /addthread <id-thread> <nama> - Tambah thread baru (karantina 7 hari jika SOS)\n\n` +
    `*Alur Input:* Kirim catatan/riset mentah langsung tanpa perintah. AI akan memecah, mendistribusikan, dan memicu *Conflict Guard* jika ada pertentangan.`,
    { parse_mode: 'Markdown' }
  );
});

bot.start((ctx) => {
  return ctx.reply(
    `👋 Halo Bro! Selamat datang di RAM Eksternal otakmu.\n\nKetik /help untuk panduan perintah. Kirim catatan risetmu kapan saja untuk mulai mengurai prinsip harian.`
  );
});

// Listing threads
bot.command(['threads', 'thread'], async (ctx) => {
  try {
    await initDb();
    const threads = await getAllThreads();
    let text = `📋 **Daftar Thread Sistem OS Otakmu:**\n\n`;

    const active = threads.filter(t => t.status === 'active');
    const cold = threads.filter(t => t.status === 'cold');
    const sandbox = threads.filter(t => t.status === 'sandbox');

    text += `🔥 **Active Threads (Hype - Maks 3):** (${active.length}/3)\n`;
    if (active.length === 0) text += `_Tidak ada thread aktif_\n`;
    else active.forEach(t => { text += `• \`${t.id}\` - ${t.name}\n`; });

    text += `\n❄️ **Cold Threads (Standby - On-demand):**\n`;
    if (cold.length === 0) text += `_Tidak ada thread standby_\n`;
    else cold.forEach(t => { text += `• \`${t.id}\` - ${t.name}\n`; });

    if (sandbox.length > 0) {
      text += `\n⏳ **Sandbox (Karantina SOS):**\n`;
      sandbox.forEach(t => {
        const remaining = Math.max(0, Math.ceil((new Date(t.quarantine_until) - new Date()) / (1000 * 60 * 60 * 24)));
        text += `• \`${t.id}\` - ${t.name} (Sisa Karantina: ${remaining} hari)\n`;
      });
    }

    return ctx.reply(text, { parse_mode: 'Markdown' });
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal mengambil daftar thread.');
  }
});

// Focus config (via Inline Keyboard)
bot.command('focus', async (ctx) => {
  try {
    await initDb();
    const threads = await getAllThreads();
    const buttons = threads.map(t => {
      const statusIcon = t.status === 'active' ? '🔥 Active' : t.status === 'cold' ? '❄️ Cold' : '⏳ Sandbox';
      return [Markup.button.callback(`${t.name} (${statusIcon})`, `toggle_${t.id}`)];
    });
    return ctx.reply('🎯 **Pilih Thread untuk diaktifkan/dinonaktifkan (Maks 3 Aktif):**', Markup.inlineKeyboard(buttons));
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal memuat pengelola fokus.');
  }
});

// Add thread
bot.command('addthread', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  if (args.length < 2) {
    return ctx.reply('❌ Format salah. Gunakan: /addthread <id-thread-hyphenated> <Nama Panjang Thread>');
  }
  const id = args[0].toLowerCase().replace(/\s+/g, '-');
  const name = args.slice(1).join(' ');

  try {
    await initDb();
    const exists = await getThread(id);
    if (exists) return ctx.reply(`❌ Thread dengan ID \`${id}\` sudah ada.`);

    const isCore = ['pethalvoid', 'nutra', 'career-search'].includes(id);
    const status = isCore ? 'cold' : 'sandbox';
    const quarantineDays = isCore ? 0 : 7;

    await createThread(id, name, status, quarantineDays);

    if (isCore) {
      return ctx.reply(`✅ Thread Core \`${id}\` (${name}) berhasil dibuat dengan status **Cold (Standby)**.`);
    } else {
      return ctx.reply(
        `⏳ **Shiny Object Sandbox Activated!**\n\n` +
        `Thread baru \`${id}\` (${name}) dimasukkan ke karantina selama **7 hari**.\n` +
        `Ini untuk menyeimbangkan dorongan dopamin sesaat. Bot akan mengingatkanmu 7 hari lagi untuk evaluasi kelayakan.`
      );
    }
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal menambahkan thread baru.');
  }
});

// Load context cheat sheet
bot.command('load', async (ctx) => {
  const threadId = ctx.message.text.split(' ')[1];
  if (!threadId) {
    return ctx.reply('❌ Format salah. Gunakan: /load <id-thread>');
  }

  try {
    await initDb();
    const thread = await getThread(threadId);
    if (!thread) return ctx.reply(`❌ Thread \`${threadId}\` tidak ditemukan.`);

    const principles = await getPrinciplesByThread(threadId);
    const logs = await getLogsByThread(threadId, 5);

    ctx.reply(`⏳ Loading context untuk \`${thread.name}\`...`);

    const summary = await summarizeContext(thread.name, principles, logs);
    return ctx.reply(summary, { parse_mode: 'Markdown' });
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal mengambil context.');
  }
});

// Log quick progress
bot.command('log', async (ctx) => {
  const text = ctx.message.text;
  const match = text.match(/^\/log\s+([a-zA-Z0-9-_]+)\s+(.+)$/);
  
  if (!match) {
    return ctx.reply('❌ Format salah. Gunakan: /log <id-thread> <catatan progress Anda>');
  }

  const threadId = match[1];
  const logContent = match[2];

  try {
    await initDb();
    const thread = await getThread(threadId);
    if (!thread) return ctx.reply(`❌ Thread \`${threadId}\` tidak ditemukan.`);

    await addLog(threadId, logContent);
    return ctx.reply(`✅ Progress dicatat ke thread **${thread.name}**:\n"${logContent}"`);
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal mencatat progress.');
  }
});

async function sendTelegramReviewCard(ctx, threadId, principleId = null, editMessage = false) {
  const thread = await getThread(threadId);
  if (!thread) return ctx.reply('❌ Thread tidak ditemukan.');

  const principles = await getPrinciplesByThread(threadId);
  if (principles.length === 0) {
    const text = `🎉 Semua prinsip dalam thread **${thread.name}** selesai diulas!`;
    return editMessage ? ctx.editMessageText(text) : ctx.reply(text);
  }

  // Sort principles by next_review_at ASC (oldest reviewed / due first)
  principles.sort((a, b) => new Date(a.next_review_at) - new Date(b.next_review_at));

  let p = principles[0];
  if (principleId) {
    const found = principles.find(item => item.id === principleId);
    if (found) p = found;
  }

  const countDue = principles.filter(item => new Date(item.next_review_at) <= new Date()).length;

  const text = `📌 *Thread: ${thread.name}* (${countDue} due)\n\n"${p.content}"\n\n_Jeda saat ini: ${p.interval_days} hari_`;

  const buttons = [
    [
      Markup.button.callback('✅ Paham', `paham_${p.id}`),
      Markup.button.callback('✏️ Edit', `edit_${p.id}`)
    ],
    [
      Markup.button.callback('🗑️ Hapus', `del_pr_${p.id}`),
      Markup.button.callback('Berikutnya ➡️', `next_pr_${threadId}_${p.id}`)
    ]
  ];

  if (editMessage) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: Markup.inlineKeyboard(buttons).reply_markup });
    } catch (_) {
      await ctx.answerCbQuery();
    }
  } else {
    await ctx.reply(text, { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) });
  }
}

bot.command('review', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const threadId = args[0];

  try {
    await initDb();
    if (threadId) {
      return sendTelegramReviewCard(ctx, threadId.toLowerCase());
    }

    const threads = await getAllThreads();
    const due = await getPrinciplesForReview();

    const buttons = threads.map(t => {
      const count = due.filter(p => p.thread_id === t.id).length;
      const label = `${t.name} ${count > 0 ? `⚡ (${count} due)` : ''}`;
      return [Markup.button.callback(label, `rev_thread_${t.id}`)];
    });

    return ctx.reply('🧠 **Pilih Thread yang ingin Anda ulas:**', Markup.inlineKeyboard(buttons));
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal memuat sesi review.');
  }
});

bot.command('tanya', async (ctx) => {
  const text = ctx.message.text;
  const match = text.match(/^\/tanya\s+(.+)$/);
  if (!match) {
    return ctx.reply('❌ Format salah. Gunakan: /tanya <pertanyaan Anda>');
  }
  const query = match[1];
  await ctx.reply('🧠 Menghubungi OS Otak AI...');

  try {
    await initDb();
    const allPrinciples = await getAllPrinciples();
    const answer = await consultAI(query, allPrinciples);
    return ctx.reply(answer, { parse_mode: 'Markdown' });
  } catch (error) {
    console.error(error);
    return ctx.reply('❌ Gagal berdiskusi dengan AI.');
  }
});

// Focus Toggler Callback Action
bot.action(/^toggle_(.+)$/, async (ctx) => {
  const threadId = ctx.match[1];
  try {
    await initDb();
    const thread = await getThread(threadId);
    if (!thread) return ctx.answerCbQuery('Thread tidak ditemukan.');

    if (thread.status === 'sandbox') {
      const remaining = Math.max(0, Math.ceil((new Date(thread.quarantine_until) - new Date()) / (1000 * 60 * 60 * 24)));
      if (remaining > 0) {
        return ctx.reply(`🚫 Thread ini masih dikarantina SOS selama ${remaining} hari lagi. Tahan rasa penasaranmu!`);
      }
    }

    if (thread.status === 'active') {
      await updateThreadStatus(threadId, 'cold');
      ctx.reply(`❄️ Thread **${thread.name}** diturunkan ke status **Cold (Standby)**.`);
    } else {
      const activeThreads = await getActiveThreads();
      if (activeThreads.length >= 3) {
        return ctx.reply(
          `🚫 **RAM Penuh (3/3)!**\n` +
          `Kamu tidak bisa mengaktifkan thread **${thread.name}** sebelum menonaktifkan salah satu thread aktif saat ini via /focus.`
        );
      }
      await updateThreadStatus(threadId, 'active');
      ctx.reply(`🔥 Thread **${thread.name}** diaktifkan ke **Hype (Active)**!`);
    }

    await ctx.answerCbQuery();
    // Refresh Focus keyboard
    const threads = await getAllThreads();
    const buttons = threads.map(t => {
      const statusIcon = t.status === 'active' ? '🔥 Active' : t.status === 'cold' ? '❄️ Cold' : '⏳ Sandbox';
      return [Markup.button.callback(`${t.name} (${statusIcon})`, `toggle_${t.id}`)];
    });
    return ctx.editMessageText('🎯 **Pilih Thread untuk diaktifkan/dinonaktifkan (Maks 3 Aktif):**', Markup.inlineKeyboard(buttons));
  } catch (error) {
    console.error(error);
    return ctx.answerCbQuery('Gagal memperbarui status thread.');
  }
});

// Spaced Retention callback handlers
bot.action(/^paham_(\d+)$/, async (ctx) => {
  const principleId = parseInt(ctx.match[1]);
  try {
    await initDb();
    const principle = await getPrinciple(principleId);
    if (!principle) return ctx.answerCbQuery('Prinsip tidak ditemukan.');

    const currentInterval = principle.interval_days || 1;
    const newInterval = Math.min(365, currentInterval * 2);

    await updatePrincipleReview(principleId, newInterval);
    
    const originalText = ctx.callbackQuery.message.text;
    await ctx.editMessageText(
      `${originalText}\n\n✅ *Terasimilasi!* (Akan muncul lagi dalam ${newInterval} hari)`,
      { parse_mode: 'Markdown' }
    );
    return ctx.answerCbQuery('Prinsip terasimilasi!');
  } catch (error) {
    console.error(error);
    return ctx.answerCbQuery('Gagal mengupdate review.');
  }
});

bot.action(/^rev_thread_(.+)$/, async (ctx) => {
  const threadId = ctx.match[1];
  try {
    await initDb();
    await sendTelegramReviewCard(ctx, threadId, null, true);
  } catch (error) {
    console.error(error);
    await ctx.reply('❌ Gagal memuat ulasan thread.');
  }
  return ctx.answerCbQuery();
});

bot.action(/^del_pr_(\d+)$/, async (ctx) => {
  const principleId = parseInt(ctx.match[1]);
  try {
    await initDb();
    await deletePrinciple(principleId);
    await ctx.editMessageText('🗑️ *Prinsip berhasil dihapus secara permanen dari database.*', { parse_mode: 'Markdown' });
    await ctx.answerCbQuery('Prinsip dihapus!');
  } catch (error) {
    console.error(error);
    await ctx.answerCbQuery('Gagal menghapus prinsip.');
  }
});

bot.action(/^next_pr_(.+)_(.+)$/, async (ctx) => {
  const threadId = ctx.match[1];
  const currentPrincipleId = parseInt(ctx.match[2]);

  try {
    await initDb();
    const principles = await getPrinciplesByThread(threadId);
    if (principles.length <= 1) {
      await ctx.answerCbQuery('Hanya ada 1 prinsip di thread ini.');
      return;
    }

    // Sort by next_review_at ASC
    principles.sort((a, b) => new Date(a.next_review_at) - new Date(b.next_review_at));

    const currentIndex = principles.findIndex(item => item.id === currentPrincipleId);
    let nextIndex = currentIndex + 1;
    if (nextIndex >= principles.length || nextIndex === -1) {
      nextIndex = 0; // Wrap around to the start
    }

    const nextPrinciple = principles[nextIndex];
    await sendTelegramReviewCard(ctx, threadId, nextPrinciple.id, true);
  } catch (error) {
    console.error(error);
    await ctx.answerCbQuery('Gagal memuat prinsip berikutnya.');
  }
});

bot.action(/^edit_(\d+)$/, async (ctx) => {
  const principleId = parseInt(ctx.match[1]);
  await setBotState('active_edit_id', principleId);
  await ctx.answerCbQuery();
  return ctx.reply('📝 Silakan ketik revisi baru untuk prinsip tersebut (Balas langsung pesan ini):');
});

// Conflict handler callback buttons
bot.action(/^conflict_replace_(\d+)$/, async (ctx) => {
  const pendingIndex = parseInt(ctx.match[1]);
  try {
    await initDb();
    const pendingConflicts = await getBotState('pending_conflicts') || [];
    const item = pendingConflicts[pendingIndex];
    if (!item) return ctx.answerCbQuery('Data kadaluarsa.');

    if (item.existing_id) {
      await deletePrinciple(item.existing_id);
    }
    await addPrinciple(item.thread_id, item.content);
    ctx.reply(`✅ Lama diganti. Prinsip baru berhasil disimpan ke **${item.thread_id}**:\n"${item.content}"`);

    // Clean up
    pendingConflicts[pendingIndex] = null;
    await setBotState('pending_conflicts', pendingConflicts);
  } catch (error) {
    console.error(error);
    ctx.reply('❌ Gagal memproses penggantian.');
  }
  return ctx.answerCbQuery();
});

bot.action(/^conflict_skip_(\d+)$/, async (ctx) => {
  const pendingIndex = parseInt(ctx.match[1]);
  try {
    const pendingConflicts = await getBotState('pending_conflicts') || [];
    ctx.reply('⏭️ Prinsip baru dilewati / diabaikan.');
    pendingConflicts[pendingIndex] = null;
    await setBotState('pending_conflicts', pendingConflicts);
  } catch (error) {
    console.error(error);
  }
  return ctx.answerCbQuery();
});

// Text Catch-all Handler
bot.on('text', async (ctx) => {
  const text = ctx.message.text;

  try {
    await initDb();
    // 1. Edit Wizard Mode
    const activeEditId = await getBotState('active_edit_id');
    
    if (text.startsWith('/')) {
      if (text.toLowerCase() === '/cancel' && activeEditId) {
        await setBotState('active_edit_id', null);
        return ctx.reply('❌ Pengeditan dibatalkan.');
      }
      return; // Let Telegraf route command messages to command handlers
    }

    if (activeEditId) {
      await setBotState('active_edit_id', null); // Reset state
      await updatePrincipleContent(activeEditId, text);
      return ctx.reply(`✅ Prinsip berhasil direvisi menjadi:\n"${text}"`);
    }

    // 2. Dump Notes
    const waitMsg = await ctx.reply('⏳ Memproses & mengklasifikasi catatan riset...');
    const existingThreads = await getAllThreads();
    const slicedItems = await parseAndSliceInput(text, existingThreads);

    for (const item of slicedItems) {
      let thread = existingThreads.find(t => t.id === item.thread_id);
      if (!thread) {
        const name = item.new_thread_name || `New Thread: ${item.thread_id}`;
        await createThread(item.thread_id, name, 'sandbox', 7);
        ctx.reply(`⏳ **Thread Baru Terdeteksi:** \`${item.thread_id}\` (${name}) masuk ke karantina SOS.`);
        thread = { id: item.thread_id, name, status: 'sandbox' };
      }

      if (item.type === 'focus_change') {
        const targetStatus = item.target_status || 'active';
        if (targetStatus === 'active') {
          const activeThreads = await getActiveThreads();
          const isAlreadyActive = activeThreads.some(t => t.id === item.thread_id);

          if (isAlreadyActive) {
            ctx.reply(`ℹ️ Thread **${thread.name}** sudah dalam status aktif.`);
          } else if (activeThreads.length >= 3) {
            const activeList = activeThreads.map(t => `• ${t.name}`).join('\n');
            ctx.reply(
              `🚫 **RAM Penuh! Aktivasi Ditolak.**\n\n` +
              `Kamu ingin memfokuskan thread **${thread.name}**, tetapi slot Thread Aktif saat ini sudah penuh (3/3):\n` +
              `${activeList}\n\n` +
              `Kamu harus menonaktifkan salah satu thread aktif tersebut terlebih dahulu via /focus sebelum bisa mengaktifkan yang baru.`
            );
          } else {
            await updateThreadStatus(item.thread_id, 'active');
            ctx.reply(`🔥 Thread **${thread.name}** berhasil diaktifkan ke status **Active (Hype)**!`);
          }
        } else {
          await updateThreadStatus(item.thread_id, 'cold');
          ctx.reply(`❄️ Thread **${thread.name}** dinonaktifkan menjadi status **Cold (Standby)**.`);
        }
      } else if (item.type === 'log') {
        await addLog(item.thread_id, item.content);
        ctx.reply(`✅ Progress dicatat ke **${thread.name}**:\n"${item.content}"`);
      } else {
        const existingPrinciples = await getPrinciplesByThread(item.thread_id);
        const check = await checkConflict(item.content, existingPrinciples);

        if (check.conflict) {
          const pendingConflicts = await getBotState('pending_conflicts') || [];
          const pendingIndex = pendingConflicts.length;
          pendingConflicts.push({
            thread_id: item.thread_id,
            content: item.content,
            existing_id: check.existing_id
          });
          await setBotState('pending_conflicts', pendingConflicts);

          const conflictMsg = 
            `⚠️ **Tabrakan Prinsip pada Thread [${thread.name}]!**\n\n` +
            `• *Prinsip Baru:* "${item.content}"\n` +
            `• *Alasan Tabrakan:* ${check.reason}\n\n` +
            `Apakah Anda ingin mengganti prinsip lama dengan prinsip baru ini?`;

          await ctx.reply(conflictMsg, Markup.inlineKeyboard([
            Markup.button.callback('Ganti (Replace)', `conflict_replace_${pendingIndex}`),
            Markup.button.callback('Lewati (Skip)', `conflict_skip_${pendingIndex}`)
          ]));
        } else {
          await addPrinciple(item.thread_id, item.content);
          ctx.reply(`💡 Prinsip baru disimpan ke **${thread.name}**:\n"${item.content}"`);
        }
      }
    }

    try {
      await ctx.deleteMessage(waitMsg.message_id);
    } catch (_) {}

  } catch (error) {
    console.error(error);
    ctx.reply('❌ Terjadi kesalahan saat memproses input.');
  }
});
