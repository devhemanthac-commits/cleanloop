# CleanLoop 2.0 — Cost-Aware Cloud & AWS Evaluation Plan

## 1. Guiding Principle
> "Use AWS where it provides clear value, not merely to add another cloud. Check free-tier availability, credits, region, data handling and cost before provisioning. No paid resource or real payment setup without approval."

## 2. Recommended Primary Stack (Zero-Cost Free-Tier First)

| Capability | Chosen Service | Free Tier Allowance | Paid Threshold / Notes |
| --- | --- | --- | --- |
| Frontend Hosting | **Cloudflare Pages** | Unlimited sites, unlimited bandwidth, 500 builds/month | Free for CleanLoop 2.0 static React SPA |
| Edge API & Routing | **Cloudflare Workers** | 100,000 requests/day, 10ms CPU/req | Workers Paid (\$5/mo) only if exceeding 100k req/day or enabling Queues |
| Relational Database | **Cloudflare D1** | 5 GB storage, 5M rows read/day, 100k rows written/day | Zero egress within Worker; fits campus/community launch cleanly |
| Private Object Storage | **Cloudflare R2** | 10 GB storage/month, 1M Class A ops, 10M Class B ops, **\$0 egress** | **No AWS S3 duplication** — single primary object store avoids double storage & egress charges |
| Auth & Identity | **Firebase Authentication** | 50,000 monthly active users (Spark free tier) | Supports Google Sign-In, verified Email, Password Reset, and MFA |
| Background Jobs | **Inline `ctx.waitUntil` (Free) / CF Queues (Optional)** | Free via `ctx.waitUntil` | Cloudflare Queues requires Workers Paid (\$5/mo); codebase uses an interface that runs safely on Free Tier and switches to Queues only if explicitly enabled |
| Advisory Image Screening | **Cloudflare Workers AI (Optional)** | 10,000 Neurons/day free | Strictly opt-in & advisory; never blocks submissions if disabled/quota reached |

## 3. Why AWS Is Not Provisioned By Default
1. **No S3 Duplication**: Using R2 alongside Cloudflare Workers provides zero-egress private storage via worker-signed tokens. Adding AWS S3 would duplicate media, add IAM secret rotation overhead, and incur AWS data transfer out fees beyond free tier.
2. **No Cognito Duplication**: Firebase Auth covers Google + Email + Verification + MFA on a generous free tier without duplicating identity pools.
3. **When AWS Adds Clear Value Later (Requires Explicit Approval)**:
   - **Amazon SES** (`ap-south-1` Mumbai): If transactional notification emails exceed free-tier SMTP limits and require dedicated domain DKIM/SPF deliverability (\$0.10 / 1,000 emails).
   - **Amazon Rekognition / Bedrock** (`ap-south-1` Mumbai): Only if faculty teams explicitly request higher-accuracy batch waste sorting advisory beyond Workers AI free Neurons.
   - **AWS CloudWatch / S3 Glacier**: Only for multi-year compliance archival if institutional mandates exceed R2 10GB.

## 4. Data Residency & Privacy Compliance
- Avoid provisioning paid cloud resources or payment gateways until the operator approves:
  - Firebase project & Billing posture
  - Payment gateway merchant onboarding (e.g., Razorpay/Stripe) with receipt/refund/cancellation legal terms
  - Production domain & retention policy (`evidence_retention_days` default: 180 days)
