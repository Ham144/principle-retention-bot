import { bot } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    
    // Process the Telegram update asynchronously and respond immediately to avoid timeouts
    bot.handleUpdate(body).catch((err) => {
      console.error('Telegraf handleUpdate error:', err);
    });

    return new Response('OK', { status: 200 });
  } catch (error) {
    console.error('Error in telegram-webhook POST handler:', error);
    return new Response('Internal Server Error', { status: 500 });
  }
}

// GET request registers the webhook automatically
export async function GET(request) {
  const url = new URL(request.url);
  
  // Read forwarded headers from Nginx reverse proxy
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  const proto = request.headers.get('x-forwarded-proto') || 'https';
  const domain = `${proto}://${host}`;
  const webhookUrl = `${domain}/api/telegram-webhook`;

  // Protect this endpoint so only the authorized domain registers the webhook
  // Avoid configuring setWebhook during local development automatically if using localhost
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return Response.json({
      success: true,
      message: 'Running locally. Use ngrok or localtunnel to expose port 3000, then register manually.',
      local_webhook_suggestion: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<YOUR_TUNNEL_URL>/api/telegram-webhook`
    });
  }

  try {
    await bot.telegram.setWebhook(webhookUrl);
    return Response.json({
      success: true,
      message: `Telegram webhook set successfully to: ${webhookUrl}`
    });
  } catch (error) {
    console.error('Failed to register Telegram webhook:', error);
    return Response.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
