// Lets the AWS SDK's default credential chain use the Azure managed identity.
// Every 30 minutes it gets an Entra token for the AWS audience and writes it to a file;
// AWS_WEB_IDENTITY_TOKEN_FILE + AWS_ROLE_ARN then make the SDK call AssumeRoleWithWebIdentity.
import { writeFile } from "node:fs/promises";

export async function startAwsTokenFile(env = process.env) {
  if (env.RECOMMENDER !== "bedrock" || !env.AWS_ROLE_ARN) return;
  const { DefaultAzureCredential } = await import("@azure/identity");
  const cred = new DefaultAzureCredential();
  const file = env.AWS_WEB_IDENTITY_TOKEN_FILE || "/tmp/aws-web-identity-token";
  const scope = (env.AWS_TOKEN_AUDIENCE || "api://AzureADTokenExchange") + "/.default";
  const refresh = async () => {
    const { token } = await cred.getToken(scope);
    await writeFile(file, token, { mode: 0o600 });
  };
  await refresh();
  env.AWS_WEB_IDENTITY_TOKEN_FILE = file;
  setInterval(() => refresh().catch(e => console.error("[aws-token] refresh failed:", e.message)), 30 * 60 * 1000).unref();
}
