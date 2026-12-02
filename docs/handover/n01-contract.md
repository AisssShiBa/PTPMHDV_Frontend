# N01 - Hợp đồng notification và utility

| Area | Request | Response | Error codes | Backend source |
|---|---|---|---|---|
| Notification list | `GET /notifications/me?page=&limit=` | `notifications`, `unreadCount`, `pagination` | `401`, `500` | `notificationController.ts` |
| Mark read | `PATCH /notifications/:id/read` | Updated notification | `401`, `404` | `notificationController.ts` |
| Mark all read | `PATCH /notifications/me/read-all` | `updatedCount` | `401` | `notificationController.ts` |
| Socket ticket | `GET /notifications/socket-ticket?deviceId=` | `ticket`, `expiresAt` | `400`, `403`, `404`, `429`, `401` | `notificationController.ts`, `socket.ts` |
| Devices | `POST/GET/DELETE /notifications/devices*` | Device view/list | `409 DEVICE_LIMIT_REACHED`, `403 DEVICE_REVOKED`, `404` | `deviceController.ts`, `deviceService.ts` |
| Top-up | `POST /utilities/topup` + `Idempotency-Key` | Utility order | `400`, `401`, `409` | `utilityController.ts` |
| Bill lookup | `GET /utilities/bills/lookup` | Bill details | `400`, `422`, `504`, `401` | `utilityController.ts` |
| Bill pay | `POST /utilities/bills/pay` + `Idempotency-Key` | Utility order | `400`, `409`, `401` | `utilityController.ts` |
| Order | `GET /utilities/orders/:id` | Utility order | `400`, `404`, `401` | `utilityController.ts` |
