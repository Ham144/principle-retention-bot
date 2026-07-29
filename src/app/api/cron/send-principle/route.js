import { Markup } from 'telegraf';
import { bot } from '@/lib/telegram';
import { initDb, getPrinciplesForReview } from '@/lib/db';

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

    // 3. Fetch due principles
    const duePrinciples = await getPrinciplesForReview();
    if (duePrinciples.length === 0) {
      return Response.json({ success: true, message: 'No principles due for review today.' });
    }

    // 4. Select one randomly
    const target = duePrinciples[Math.floor(Math.random() * duePrinciples.length)];

    const message = 
      `💡 **PRINSIP ${target.thread_name.toUpperCase()} HARI INI:**\n\n` +
      `"${target.content}"`;

    // 5. Send message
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

    console.log(`Successfully pushed review principle ID ${target.id} via API trigger.`);
    
    return Response.json({
      success: true,
      message: `Pushed principle ID ${target.id}`,
      principle: target.content
    });

  } catch (error) {
    console.error('Error in send-principle API Route:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}
