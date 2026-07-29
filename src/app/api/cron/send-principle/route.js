import { Markup } from 'telegraf';
import { bot } from '@/lib/telegram';
import { initDb, getPrinciplesForReview, getExpiredSandboxThreads } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return handleCronTrigger(request);
}

export async function POST(request) {
  return handleCronTrigger(request);
}

async function handleCronTrigger(request) {
  const url = new URL(request.url);
  const secretQuery = url.searchParams.get('secret');
  const authHeader = request.headers.get('authorization');
  
  const expectedSecret = process.env.CRON_SECRET || process.env.VERCEL_CRON_SECRET;
  const authorizedUserId = process.env.AUTHORIZED_USER_ID 
    ? parseInt(process.env.AUTHORIZED_USER_ID) 
    : null;

  // 1. Security Check
  if (expectedSecret) {
    const providedSecret = authHeader ? authHeader.replace('Bearer ', '') : secretQuery;
    if (providedSecret !== expectedSecret) {
      return Response.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
  }

  if (!authorizedUserId) {
    return Response.json({ success: false, error: 'AUTHORIZED_USER_ID is not configured' }, { status: 500 });
  }

  try {
    // 2. Initialize database
    await initDb();

    // 3. Fetch due principles & expired sandbox threads
    const duePrinciples = await getPrinciplesForReview();
    const expiredSandboxThreads = await getExpiredSandboxThreads();

    if (duePrinciples.length === 0 && expiredSandboxThreads.length === 0) {
      return Response.json({ success: true, message: 'No principles or sandbox threads due for review today.' });
    }

    let target = null;
    let message = '';

    if (duePrinciples.length > 0) {
      target = duePrinciples[Math.floor(Math.random() * duePrinciples.length)];
      message = 
        `💡 **PRINSIP ${target.thread_name.toUpperCase()} HARI INI:**\n\n` +
        `"${target.content}"`;
    }

    if (expiredSandboxThreads.length > 0) {
      const sandboxList = expiredSandboxThreads.map(t => `• \`${t.id}\` - ${t.name}`).join('\n');
      if (message) message += '\n\n';
      message += 
        `⏳ **EVALUASI SHINY OBJECT:**\n` +
        `Thread berikut telah menyelesaikan karantina 7 hari. Tentukan kelayakan fokusnya sekarang (aktifkan via /focus atau hapus jika tidak perlu):\n` +
        `${sandboxList}`;
    }

    // 5. Send message
    if (target) {
      await bot.telegram.sendMessage(authorizedUserId, message, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback('✅ Paham', `paham_${target.id}`),
            Markup.button.callback('✏️ Edit', `edit_${target.id}`)
          ],
          [
            Markup.button.callback('🗑️ Hapus', `del_pr_${target.id}`),
            Markup.button.callback('Berikutnya ➡️', `next_pr_${target.thread_id}_${target.id}`)
          ]
        ])
      });
    } else {
      await bot.telegram.sendMessage(authorizedUserId, message, { parse_mode: 'Markdown' });
    }

    console.log(`Successfully executed cron job trigger. Due: ${duePrinciples.length}, Sandbox: ${expiredSandboxThreads.length}`);
    
    return Response.json({
      success: true,
      message: 'Cron job executed successfully',
      dueCount: duePrinciples.length,
      sandboxCount: expiredSandboxThreads.length
    });

  } catch (error) {
    console.error('Error in send-principle API Route:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}
