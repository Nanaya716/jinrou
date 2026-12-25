// 离线替代模型的 HTTP 响应，保留真实的 Agent、记忆处理器和 SQLite。
export function mockModel(calls) {
  return async (url, init) => {
    const request = JSON.parse(init.body);
    calls.push(request);
    const prompt = request.messages[0].content;
    const observer = prompt.startsWith('You are the memory consciousness');
    const text = observer ? '<observations>\nDate: 2026-12-25\n* 🔴 用户喜欢短局。\n</observations>' :
      String(request.messages.at(-1).content).includes('"mentioned":true') || String(request.messages.at(-1).content).includes('今晚谁来') ? '我来围观！' : 'PASS';
    const data = {id: 'offline', created: 1, model: request.model};
    if (request.stream) {
      const chunk = (delta, finish_reason) => 'data: ' + JSON.stringify({
        ...data, object: 'chat.completion.chunk', choices: [{index: 0, delta, finish_reason}],
      }) + '\n\n';
      return new Response(chunk({role: 'assistant', content: text}, null) + chunk({}, 'stop') + 'data: [DONE]\n\n',
        {headers: {'content-type': 'text/event-stream'}});
    }
    return Response.json({...data, object: 'chat.completion', choices: [
      {index: 0, message: {role: 'assistant', content: text}, finish_reason: 'stop'},
    ]});
  };
}
