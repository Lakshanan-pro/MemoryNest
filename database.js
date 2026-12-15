export function postgresURL(env) {
  return [env.DATABASE_URL, env.POSTGRES_URL, env.PRISMA_DATABASE_URL].find(
    (value) => /^(postgres(ql)?|prisma\+postgres):\/\//.test(value),
  );
}
