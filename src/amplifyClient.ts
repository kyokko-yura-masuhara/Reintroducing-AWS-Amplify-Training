import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../amplify/data/resource';

// amplify_outputs.json は `npx ampx sandbox` またはデプロイ時に生成される。
// 存在しない場合でもビルド・起動できるよう、glob で任意読み込みにしている。
const files = import.meta.glob('../amplify_outputs.json', { eager: true, import: 'default' });
const outputs = Object.values(files)[0] as Parameters<typeof Amplify.configure>[0] | undefined;

export const backendEnabled = Boolean(outputs);

if (outputs) Amplify.configure(outputs);

export const getClient = () => generateClient<Schema>();
