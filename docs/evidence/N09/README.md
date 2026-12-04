# N09 evidence — RabbitMQ outage and recovery

**Result: PASS** on an isolated local Docker Compose stack with synthetic
accounts. Two baseline payments (K=2) and two payments while RabbitMQ was
stopped (M=2) produced four distinct outbox events. After recovery, all four
events were sent, eight notification rows were present (two recipients per
event), both inbox APIs returned four events, and the receiver Socket.IO client
received four unique events with no duplicate delivery.

The test republished one actual `payment.succeeded` envelope twice with its
original event ID. Notification rows stayed at 8, inbox rows at 4, and the
replayed Socket.IO event was delivered once. Recovery took 31,550 ms. This is a
single-host scenario, not a throughput or production-availability benchmark;
no mobile emulator/physical device was used.

See [n09-live.json](./n09-live.json) and [n09-live.log](./n09-live.log) for
sanitized results. The isolated containers, network and volumes were removed.
