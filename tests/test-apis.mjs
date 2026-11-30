import assert from 'node:assert/strict';
import http from 'node:http';
import { googleTranslate, generateTk } from '../src/lib/google-translate.ts';
import { searchDunnoDictionary, shouldLookupDunno } from '../src/lib/dunno-api.ts';
import {
  resolveChatCompletionsUrl,
  resolveModelsUrl,
  streamAiContextualTranslation,
  fetchAiModels
} from '../src/lib/ai-translator.ts';

async function runTests() {
  console.log('1. Testing matheuss/google-translate-api token & live translation...');
  const tk = generateTk('Hello world');
  assert.match(tk, /^\d+\.\d+$/, 'TK token should match digits.digits format');

  const gtRes = await googleTranslate('Artificial intelligence is transforming software engineering.', {
    from: 'auto',
    to: 'vi'
  });
  console.log('   Google Translate output:', gtRes.text);
  assert.ok(gtRes.text && gtRes.text.length > 10, 'Google Translate should return translated Vietnamese text');
  assert.equal(gtRes.from.language.iso, 'en', 'Detected language should be en');

  console.log('2. Testing Dunno Dictionary API (single word & inflected word)...');
  assert.equal(shouldLookupDunno('hello', 3), true);
  assert.equal(shouldLookupDunno('a very long sentence that has more than three words', 3), false);

  const dunnoHello = await searchDunnoDictionary('hello');
  assert.equal(dunnoHello.found, true, 'Dunno should find "hello"');
  assert.equal(dunnoHello.entries[0].word, 'hello');
  assert.ok(dunnoHello.entries[0].pronounce.gb, 'Should extract GB IPA');
  assert.ok(dunnoHello.entries[0].meaningsGroups.length > 0, 'Should extract meaning groups');
  console.log(
    `   Dunno "hello" -> IPA: /${dunnoHello.entries[0].pronounce.gb}/, Meanings: ${dunnoHello.entries[0].meaningsGroups[0].means[0].mean}`
  );

  console.log('3. Testing OpenAI-compatible URL normalization & SSE Streaming...');
  assert.equal(
    resolveChatCompletionsUrl('https://api.openai.com/v1'),
    'https://api.openai.com/v1/chat/completions'
  );
  assert.equal(
    resolveChatCompletionsUrl('https://api.deepseek.com'),
    'https://api.deepseek.com/v1/chat/completions'
  );
  assert.equal(
    resolveModelsUrl('https://openrouter.ai/api/v1/'),
    'https://openrouter.ai/api/v1/models'
  );

  // Start a local mock OpenAI-compatible server to test SSE streaming & /models
  const server = http.createServer((req, res) => {
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'gpt-4o-mini' }, { id: 'deepseek-chat' }] }));
      return;
    }
    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache'
      });
      const chunks = [
        '1. **🎯 Nghĩa trong ngữ cảnh**: chạy (vận hành hệ thống)\n',
        '2. **💡 Giải thích**: Từ "run" ở đây mang nghĩa khởi chạy dịch vụ.'
      ];
      for (const c of chunks) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      res.end();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const mockBaseUrl = `http://127.0.0.1:${port}/v1`;

  try {
    const models = await fetchAiModels({ baseUrl: mockBaseUrl, apiKey: 'test-key' });
    assert.deepEqual(models, ['deepseek-chat', 'gpt-4o-mini']);

    let streamedChunks = 0;
    const aiRes = await streamAiContextualTranslation(
      {
        settings: {
          aiBaseUrl: mockBaseUrl,
          aiApiKey: 'test-key',
          aiModel: 'gpt-4o-mini',
          targetLang: 'vi'
        },
        selectedText: 'run',
        contextText: 'We need to run the background service worker in Chrome.',
        pageTitle: 'Chrome Extensions Docs',
        pageUrl: 'developer.chrome.com'
      },
      () => {
        streamedChunks++;
      }
    );

    assert.equal(streamedChunks, 2, 'Should receive 2 SSE chunks');
    assert.ok(aiRes.text.includes('Nghĩa trong ngữ cảnh'), 'Streamed AI text should match');
    console.log('   OpenAI-compatible SSE stream result verified successfully.');
  } finally {
    server.close();
  }

  console.log('\n✅ ALL TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
