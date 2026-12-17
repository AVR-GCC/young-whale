CREATE UNIQUE INDEX promotions_one_pending_per_token
ON promotions(token_id)
WHERE payment_status = 'pending';
