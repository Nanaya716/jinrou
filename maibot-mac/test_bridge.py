import asyncio
import contextlib
import json
import time
import unittest

from aiohttp import web, ClientSession
from aiohttp.test_utils import TestServer

from bridge import Bridge, alias, outgoing


class TestBridge(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        key = 'fixture-test-only'
        self.cfg = dict(token=key, ws='fake-ws', group=alias(key, 'sample-group'),
                        reference=alias(key, 'sample-group', 'sample-person'))
        self.bot = Bridge(self.cfg)
        self.frames = asyncio.Queue()
        self.packet = dict(group='sample-group', id='source', user='sample-person',
                           name='Example', text='今天谁来', mentioned=True)
        self.auth = {'Authorization': 'Bearer ' + key}

        async def ws(req):
            if req.headers.get('platform') != 'qq' or req.headers.get('authorization') != 'fake-ws':
                raise web.HTTPUnauthorized()
            self.socket = web.WebSocketResponse()
            await self.socket.prepare(req)
            async for frame in self.socket:
                await self.frames.put(frame.json())
            return self.socket

        app = web.Application()
        app.router.add_post('/message', self.bot.handle)
        app.router.add_get('/maim/{bot}/ws', ws)
        self.server = TestServer(app, host='127.0.0.1')
        await self.server.start_server()
        self.http = ClientSession()
        self.task = asyncio.create_task(self.bot.listen(str(self.server.make_url('/maim/'+'0'*32+'/ws').with_scheme('ws'))))
        for _ in range(80):
            if self.bot.ws:
                break
            await asyncio.sleep(.01)
        self.assertIsNotNone(self.bot.ws)

    async def asyncTearDown(self):
        self.task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await self.task
        await self.http.close()
        await self.server.close()

    async def post(self, body, headers):
        async with self.http.post(self.server.make_url('/message'), headers=headers, json=body) as r:
            return r.status, await r.json() if r.status == 200 else None

    def packet_out(self, group, key, ref, text):
        return dict(message_info=dict(platform='qq', message_id=key, time=time.time(), group_info=dict(group_id=group)),
                    message_segment=dict(type='seglist', data=[dict(type='reply', data=ref), dict(type='text',data=text)]))

    async def test_auth(self):
        self.assertEqual((await self.post(self.packet, {}))[0], 401)
        self.assertEqual((await self.post({}, self.auth))[0], 400)
        self.assertEqual((await self.post(dict(self.packet, group='other'), self.auth))[0], 403)
        self.assertTrue(self.frames.empty())

    async def test_delivery(self):
        request = asyncio.create_task(self.post(self.packet, self.auth))
        packet = await asyncio.wait_for(self.frames.get(), 2)
        info = packet['message_info']
        self.assertNotIn('sample-person', json.dumps(packet))
        self.assertEqual(info['user_info']['user_nickname'], '05q')
        self.assertEqual(packet['message_segment']['data'][0]['type'], 'at')
        ref = info['message_id']
        await self.socket.send_json(self.packet_out('other','a',ref,'别群'))
        await self.socket.send_json(self.packet_out(self.bot.group,'b','gone','迟到'))
        await self.socket.send_json(self.packet_out(self.bot.group,'c',ref,'聊天反馈：不公开'))
        await self.socket.send_json(self.packet_out(self.bot.group,'d',ref,'来啊\n[[sticker:疑惑]]'))
        self.assertEqual(await asyncio.wait_for(request, 2), (200, dict(reply='【来啊】', sticker='疑惑')))

    async def test_consecutive_normal_replies(self):
        for i in range(2):
            body = dict(self.packet, id=f'source-{i}', mentioned=False)
            request = asyncio.create_task(self.post(body, self.auth))
            frame = await asyncio.wait_for(self.frames.get(), 2)
            ref = frame['message_info']['message_id']
            await self.socket.send_json(self.packet_out(self.bot.group, f'out-{i}', ref, f'回复{i}'))
            self.assertEqual(await asyncio.wait_for(request, 2), (200, dict(reply=f'【回复{i}】', sticker=None)))

    async def test_silence(self):
        self.assertIsNone(await self.bot.ask(self.packet, timeout=.05))
        self.assertFalse(self.bot.pending)
        self.bot.dispatch(self.packet_out(self.bot.group, 'late', 'source', '晚到'))
        self.assertIsNone(outgoing(dict(type='text', data='（abcdef1234567890）')))
        self.assertIsNone(outgoing(dict(type='text', data='PASS')))
        self.assertEqual(outgoing(dict(type='text', data='【'+'好'*366+'】'))[1]['reply'], '【'+'好'*366+'】')
        self.assertEqual(outgoing(dict(type='text', data='好'*801))[1]['reply'], '【'+'好'*798+'】')
        self.assertEqual(outgoing(dict(type='text', data='你好'))[1]['reply'], '【你好】')
        self.assertEqual(outgoing(dict(type='text', data='【你好】'))[1]['reply'], '【你好】')
        self.assertEqual(outgoing(dict(type='text', data='【【你好】】'))[1]['reply'], '【你好】')
        self.assertEqual(outgoing(dict(type='text', data='【'+'好'*801+'】'))[1]['reply'], '【'+'好'*798+'】')
        self.assertIsNone(outgoing(dict(type='text', data='【PASS】')))
        self.assertIsNone(outgoing(dict(type='text', data='[[sticker:震惊]]'))[1]['reply'])
        self.assertIsNone(outgoing(dict(type='text', data='[[sticker:不存在]]')))
        self.assertEqual(outgoing(dict(type='text', data='[[sticker:震惊]]'))[1]['sticker'],'震惊')

    async def test_disconnect(self):
        pending = asyncio.create_task(self.bot.ask(self.packet, timeout=3))
        await asyncio.wait_for(self.frames.get(), 1)
        await self.socket.close()
        self.assertIsNone(await asyncio.wait_for(pending, 1))


if __name__ == '__main__':
    unittest.main()
