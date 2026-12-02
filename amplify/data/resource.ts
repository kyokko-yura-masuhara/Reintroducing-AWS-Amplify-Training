import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

const schema = a.schema({
  Score: a
    .model({
      score: a.integer().required(),
      lines: a.integer().required(),
      level: a.integer().required(),
    })
    .authorization((allow) => [
      // 本人は作成・更新・削除・参照ができ、ログイン済みユーザー全員がランキングとして参照できる
      allow.owner(),
      allow.authenticated().to(['read']),
    ]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
});
