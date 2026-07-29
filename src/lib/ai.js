const apiKey = process.env.OPENROUTER_API_KEY;
const modelName = process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash';

if (!apiKey) {
  console.warn('Warning: OPENROUTER_API_KEY is not set in environment variables.');
}

async function callOpenRouter(prompt, responseJson = false) {
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is missing');
  }

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    'HTTP-Referer': 'https://github.com/yafizham/principle-retention-bot',
    'X-Title': 'Principle Retention Bot'
  };
  
  const body = {
    model: modelName,
    messages: [
      { role: 'user', content: prompt }
    ]
  };

  if (responseJson) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenRouter API error: ${res.status} - ${errText}`);
  }

  const data = await res.json();
  return data.choices[0].message.content;
}

export async function parseAndSliceInput(text, existingThreads) {
  if (!apiKey) {
    return [{
      thread_id: existingThreads[0]?.id || 'inbox',
      content: text.trim(),
      type: 'principle',
      confidence: 'high'
    }];
  }

  const threadsStr = existingThreads.map(t => `${t.id} (${t.name})`).join(', ');

  const prompt = `
    Analyze the following user input and slice it into individual actions, principles, progress logs, or focus changes.
    
    This input might be extremely complex, long, and contain multiple paragraphs with overlapping ideas.
    Be highly intelligent, objective, and analytical. Follow these specific rules:

    RULES FOR SLICING & CATEGORIZATION:
    1. Explicit User Prefixes (Mandatory): If the input starts with a prefix followed by a colon (e.g., "personal: ...", "hexadim: ..."), and this prefix does not match any existing thread ID, you MUST treat it as a request to create a NEW thread. The thread_id must be the lowercase, hyphenated prefix (e.g., "personal" or "hexadim"), and "new_thread_name" should be the capitalized version (e.g. "Personal" or "Hexadim").
    2. Bias Towards Existing Threads (Cocokologi): If there is NO explicit user prefix, force-map items to existing threads: [${threadsStr}] if they are related to digital business, programming, automation, or marketing. Do not invent new threads unless the topic is 100% unrelated to any existing threads.
    3. Smart Grouping (Cohesive Blocks): If the input contains a structured list, a set of parameters, or a summarized breakdown (e.g., list of weights like '#1 Margin 33%...', or numbered lists of criteria/variables), DO NOT shred or split them into separate line items. Keep the entire block/list intact as a SINGLE cohesive principle or log string.
    4. Strict Noise Filtering (Do NOT ignore personal rules): You must ONLY ignore pure conversational filler (e.g., "halo bot", "test"), temporary complaints ("capek banget hari ini"), or rhetorical filler.
       DO NOT ignore lifestyle rules, relationship variables, partner criteria, health/diet guidelines, philosophy, or personal goals (e.g., "variabel mutlak cari istri", "workout schedule"). These are highly strategic personal principles that the user wants to retain.
    5. Content Formatting: Make each content string clean, preserving the original formatting of cohesive lists or parameter blocks. Do not add conversational intro/outro text.
    6. Classify the item type:
       - "principle": A rule, threshold, guideline, or principle to be reviewed over time (including relationship rules, lifestyle criteria, and business parameter lists).
       - "log": A simple record of historical progress or work done.
       - "focus_change": An explicit intent to focus, activate, or deactivate a thread.
       - "ignore": For pure chat filler, greetings, or temporary complaints only.
    7. Set "confidence":
       - "high": If the classification to an existing thread is certain, or if the user explicitly used a prefix matching an existing thread.
       - "low": If you are proposing a NEW thread (no matching ID exists) or if the mapping to an existing thread is highly ambiguous.

    Existing threads: [${threadsStr}]
    
    User Input:
    ${JSON.stringify(text)}

    Your output MUST be a JSON object containing a "results" array matching this structure:
    {
      "results": Array<{
        thread_id: string;
        new_thread_name?: string;
        content: string;
        type: 'principle' | 'log' | 'focus_change' | 'ignore';
        confidence: 'high' | 'low';
        target_status?: 'active' | 'cold';
      }>
    }
  `;

  try {
    const responseText = await callOpenRouter(prompt, true);
    let cleaned = responseText.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    }
    const parsed = JSON.parse(cleaned);
    return parsed.results || [];
  } catch (error) {
    console.error('Error in parseAndSliceInput:', error);
    return [{
      thread_id: existingThreads[0]?.id || 'inbox',
      content: text,
      type: 'principle',
      confidence: 'high'
    }];
  }
}

export async function checkConflict(newContent, existingPrinciples) {
  if (!apiKey || existingPrinciples.length === 0) {
    return { conflict: false, existing_id: null, reason: null };
  }

  const existingList = existingPrinciples.map(p => `ID ${p.id}: "${p.content}"`).join('\n');

  const prompt = `
    Compare the following NEW principle against the list of EXISTING principles for the same project.
    Determine if the NEW principle directly contradicts, clashes with, or is an obvious duplicate of one of the EXISTING principles.

    New Principle:
    ${JSON.stringify(newContent)}

    Existing Principles:
    ${existingList}

    Your output MUST be a JSON object matching this structure. The "reason" field must be written in clear, concise Bahasa Indonesia:
    {
      "conflict": boolean,
      "is_duplicate": boolean, // Set to true if it is an exact duplicate or has identical semantic meaning, rather than a contradiction
      "existing_id": number | null, // The ID of the conflicting existing principle, or null if no conflict
      "reason": string | null // Penjelasan dalam Bahasa Indonesia kenapa bertentangan (misal: "Sama persis dengan ID 12 yang menyatakan X" atau "Bertentangan dengan ID 2 yang melarang X"), atau null
    }
  `;

  try {
    const responseText = await callOpenRouter(prompt, true);
    let cleaned = responseText.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    }
    return JSON.parse(cleaned);
  } catch (error) {
    console.error('Error in checkConflict:', error);
    return { conflict: false, existing_id: null, reason: null };
  }
}

export async function summarizeContext(threadName, principles, logs) {
  const pText = principles.map(p => `- ${p.content}`).join('\n');
  const lText = logs.map(l => `- ${l.content} (${new Date(l.created_at).toLocaleDateString()})`).join('\n');

  if (!apiKey) {
    return `🧠 **Context: ${threadName}**\n\n**Core Principles:**\n${pText || '- No principles.'}\n\n**Recent Progress:**\n${lText || '- No logs.'}`;
  }

  const prompt = `
    Summarize the current context for the thread: "${threadName}".
    We want to produce a fast, dense "cheat-sheet" that the user can read in 10 seconds before starting work or joining a meeting.

    Active Principles:
    ${pText || '(None)'}

    Recent Activity/Logs:
    ${lText || '(None)'}

    Format the output cleanly in markdown in Indonesian (Bahasa Indonesia):
    🧠 **Context: ${threadName}**

    **Core Principles:**
    (Provide 2-3 most important active principles as bullet points, simplified)

    **Recent Progress:**
    (Provide 2-3 most important recent progress points, simplified)

    Make the response very concise, structured, and impactful. No opening/closing remarks.
  `;
  
  try {
    return await callOpenRouter(prompt, false);
  } catch (error) {
    console.error('Error in summarizeContext:', error);
    return `Failed to summarize context for ${threadName}.`;
  }
}

export async function consultAI(query, principles) {
  const pList = principles.map(p => `- [Thread: ${p.thread_id}] ${p.content}`).join('\n');
  const prompt = `
    User query: "${query}"

    User Core Principles (MANDATORY STRATEGIC CONSTRAINTS - DO NOT CONTRADICT OR VIOLATE THESE):
    ${pList || '- Belum ada prinsip.'}

    Provide a creative, practical, and highly strategic answer. Use your web knowledge to look up details if needed (e.g. Meta Ads specs, JS framework updates, target audience behaviors), but the response MUST be strictly framed and filtered under the user's custom principles.
    Respond in friendly, straightforward Indonesian. Keep it concise, structured, and highly actionable (bullet points are preferred).
  `;

  try {
    return await callOpenRouter(prompt, false);
  } catch (error) {
    console.error('Error in consultAI:', error);
    return 'Gagal berdiskusi dengan AI. Coba beberapa saat lagi.';
  }
}
