// Play events go to Azure Event Hubs. A Capture or Stream Analytics job lands them in
// Google Cloud Storage, and BigQuery loads them for listening analytics (see analytics/).
export async function createEventSink(env = process.env) {
  if (!env.EVENTHUB_FQDN) return { send: async (e) => console.log("[play-event]", JSON.stringify(e)), close: async () => {} };
  const { EventHubProducerClient } = await import("@azure/event-hubs");
  const { DefaultAzureCredential } = await import("@azure/identity");
  const producer = new EventHubProducerClient(env.EVENTHUB_FQDN, env.EVENTHUB_NAME, new DefaultAzureCredential());
  return {
    send: async (e) => { const batch = await producer.createBatch({ partitionKey: e.userId }); batch.tryAdd({ body: e }); await producer.sendBatch(batch); },
    close: () => producer.close()
  };
}
