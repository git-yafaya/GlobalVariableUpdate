// 模型解析页：开关与接口配置（API 地址、KEY、模型）。开启后，收到回复时另发一次请求来更新变量。改动立即生效，不需要保存。
import { useState } from 'preact/hooks';
import { logWarn } from '../../debug-log.js';
import { errorText, listModels, readExtraModel, writeExtraModel } from '../../extra-model.js';
import { Button, Dropdown, Group, IconButton, Row, Section, Switch, cx } from '../kit.jsx';
import { Page } from '../panel.jsx';

/** 所填地址的模型：手动填写，或获取列表后从中选择。地址和 KEY 改动后由调用方换 key 重新挂载，旧列表随之作废。 */
function ModelField({ url, model, required, onChange }) {
  const [list, setList] = useState({ phase: 'idle', models: null });
  const load = async () => {
    setList({ phase: 'loading', models: null });
    try {
      const models = await listModels();
      setList({ phase: models.length > 0 ? 'idle' : 'error', models: models.length > 0 ? models : null });
    } catch (error) {
      logWarn('获取模型列表失败', errorText(error));
      setList({ phase: 'error', models: null });
    }
  };
  // 手动填过的模型不在列表中时也要能看到
  const names = list.models && [...new Set([...(model ? [model] : []), ...list.models])];
  return (
    <Row wide label="模型" hint={list.phase === 'error' && '获取失败，请检查地址和 KEY'}>
      {names ? (
        <>
          <Dropdown label="模型" align="right" value={model} options={names.map(name => ({ value: name, label: name }))} onChange={onChange} />
          <IconButton icon="edit" label="手动填写" onClick={() => setList({ phase: 'idle', models: null })} />
        </>
      ) : (
        <>
          <input
            class={cx('input', required && 'is-invalid')}
            type="text"
            value={model}
            aria-label="模型"
            placeholder={url ? '必填' : '默认使用主模型'}
            spellcheck={false}
            autocapitalize="none"
            onInput={event => onChange(event.currentTarget.value.trim())}
          />
          <Button kind="ghost" size="sm" disabled={!url || list.phase === 'loading'} onClick={load}>
            {list.phase === 'loading' ? '获取中' : '获取列表'}
          </Button>
        </>
      )}
    </Row>
  );
}

export function ParsePage() {
  const [config, setConfig] = useState(readExtraModel);
  const change = changes => {
    writeExtraModel(changes);
    setConfig(current => ({ ...current, ...changes }));
  };
  const { enabled, url, key, model } = config;
  return (
    <Page crumb={['模型解析']}>
      <Section>
        <Group>
          <Row label="独立模型解析" hint="收到回复后另发一次请求更新变量，条例标题须含 [gvu_update]">
            <Switch label="启用独立模型解析" checked={enabled} onChange={on => change({ enabled: on })} />
          </Row>
        </Group>
      </Section>
      <Section title="接口" hint="不填写时，默认使用酒馆的主模型">
        <Group>
          <Row wide label="API 地址">
            <input
              class="input"
              type="url"
              value={url}
              aria-label="API 地址"
              placeholder="https://example.com/v1"
              spellcheck={false}
              autocapitalize="none"
              onInput={event => change({ url: event.currentTarget.value.trim() })}
            />
          </Row>
          <Row wide label="KEY" hint={key && !url && '填写 API 地址后生效'}>
            <input
              class="input"
              type="password"
              value={key}
              aria-label="KEY"
              autocomplete="new-password"
              onInput={event => change({ key: event.currentTarget.value.trim() })}
            />
          </Row>
          <ModelField key={`${url}\n${key}`} url={url} model={model} required={enabled && url !== '' && model === ''} onChange={name => change({ model: name })} />
        </Group>
      </Section>
    </Page>
  );
}
