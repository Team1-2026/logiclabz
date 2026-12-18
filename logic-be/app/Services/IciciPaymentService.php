<?php

namespace App\Services;

use App\Models\Order;
use Exception;
use Illuminate\Support\Facades\Log;

class IciciPaymentService
{
    protected string $env;
    protected array $config;

    public function __construct()
    {
        $this->env = config('icici.env', 'UAT');
        $this->config = config("icici.{$this->env}", []);
    }

    public function getFrontendCallbackUrl(): string
    {
        return config('icici.frontend_callback_url', 'http://localhost:3000/payment/callback');
    }

    /**
     * Generate ICICI PG HMAC-SHA256 secureHash per Secure_Hash_Functions_Reference.
     * Sorts top-level keys ascending (SORT_STRING), excludes secureHash,
     * JSON-encodes nested arrays, and concatenates values directly.
     */
    public function generateSecureHash(array $requestData): string
    {
        $secretKey = $this->config['key'] ?? 'db06cca0-838b-4e01-8b20-6ac446ffb6bd';
        $data = $requestData;
        unset($data['secureHash']);

        $keys = array_keys($data);
        sort($keys, SORT_STRING);

        $hashText = '';
        foreach ($keys as $key) {
            $value = $data[$key];
            if (is_array($value)) {
                $hashText .= json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
            } elseif (is_bool($value)) {
                $hashText .= $value ? 'true' : 'false';
            } elseif (!is_null($value)) {
                $hashText .= (string) $value;
            }
        }

        return hash_hmac('sha256', $hashText, $secretKey);
    }

    /**
     * Verify HMAC-SHA256 secureHash on incoming ICICI return POST or webhook payloads.
     */
    public function verifySecureHash(array $payload): bool
    {
        if (empty($payload['secureHash'])) {
            return false;
        }

        $expected = $this->generateSecureHash($payload);
        return hash_equals(strtolower($expected), strtolower((string) $payload['secureHash']));
    }

    /**
     * Check whether an ICICI responseCode / txnStatus indicates a successful transaction.
     */
    public function isSuccessCode(?string $responseCode, ?string $txnStatus = null): bool
    {
        $code = trim((string) $responseCode);
        $status = strtoupper(trim((string) $txnStatus));

        return in_array($code, ['0', '00', '000', '0000', 'P1000', 'R1000'], true)
            || $status === 'SUC';
    }

    /**
     * Initiate Sale transaction with ICICI PG.
     */
    public function initiateSale(Order $order, array $customerData, bool $simulateIfUnreachable = true): array
    {
        $merchantId = $this->config['merchant_id'] ?? '100000000007164';
        $aggregatorId = $this->config['aggregator_id'] ?? 'A100000000007164';
        $apiEndpoint = $this->config['api']['initiate_sale'] ?? 'https://pgpayuat.icicibank.com/tsp/pg/api/v2/initiateSale';
        $returnUrl = $this->config['return_url'] ?? 'http://127.0.0.1:8000/api/v1/payment/callback';

        date_default_timezone_set(config('icici.timezone', 'Asia/Kolkata'));

        $merchantTxnNo = $order->order_number;
        $txnDate = date('YmdHis');
        $amount = number_format((float) $order->total_amount, 2, '.', '');
        $mobile = preg_replace('/[^0-9]/', '', $customerData['phone'] ?? '9876543210');
        if (strlen($mobile) > 10) {
            $mobile = substr($mobile, -10);
        }

        $data = [
            'addlParam1'       => (string) $order->id,
            'addlParam2'       => (string) ($customerData['gstin'] ?? ''),
            'amount'           => $amount,
            'currencyCode'     => '356', // INR ISO numeric code
            'customerEmailID'  => $customerData['email'] ?? 'client@logiclabz.com',
            'customerMobileNo' => $mobile ?: '9876543210',
            'customerName'     => $customerData['name'] ?? 'LogicLabz Customer',
            'merchantId'       => $merchantId,
            'merchantTxnNo'    => $merchantTxnNo,
            'payType'          => '0',
            'returnURL'        => $returnUrl,
            'transactionType'  => 'SALE',
            'txnDate'          => $txnDate,
        ];
        if (!empty($aggregatorId)) {
            $data['aggregatorID'] = $aggregatorId;
        }

        $data['secureHash'] = $this->generateSecureHash($data);
        $jsonPayload = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

        $gatewayErrorMessage = null;

        // Attempt ICICI PG API call
        try {
            $ch = curl_init($apiEndpoint);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $jsonPayload);
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($ch, CURLOPT_TIMEOUT, 8);
            if (app()->environment('local')) {
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);
            }

            $response = curl_exec($ch);
            $curlError = curl_error($ch);
            curl_close($ch);

            if ($response && !$curlError) {
                $responseData = json_decode($response, true);
                if (isset($responseData['redirectURI'], $responseData['tranCtx'])) {
                    $redirectUrl = $responseData['redirectURI'] . '?tranCtx=' . $responseData['tranCtx'];
                    return [
                        'success' => true,
                        'is_simulated' => false,
                        'redirect_url' => $redirectUrl,
                        'merchant_txn_no' => $merchantTxnNo,
                        'raw_response' => $responseData,
                    ];
                }
                $gatewayErrorMessage = $responseData['responseDescription'] ?? $responseData['respDescription'] ?? null;
                Log::warning('ICICI PG initiateSale unexpected response', ['response' => $responseData]);
            }
        } catch (Exception $e) {
            Log::warning('ICICI PG initiateSale network error: ' . $e->getMessage());
        }

        // If in development/sandbox and bank API is unreachable or blocked
        $allowSimulation = $simulateIfUnreachable
            && config('icici.simulate_fallback', true)
            && app()->environment('local');

        if ($allowSimulation) {
            $frontendUrl = $this->getFrontendCallbackUrl();
            $simulatedRedirect = $frontendUrl . (str_contains($frontendUrl, '?') ? '&' : '?') . http_build_query([
                'status' => 'SUCCESS',
                'merchantTxnNo' => $merchantTxnNo,
                'amount' => $amount,
                'order_id' => $order->id,
                'txnid' => 'ICICI' . date('YmdHis'),
                'is_simulated' => '1',
            ]);

            return [
                'success' => true,
                'is_simulated' => true,
                'redirect_url' => $simulatedRedirect,
                'merchant_txn_no' => $merchantTxnNo,
                'note' => 'Development sandbox fallback enabled for seamless testing.',
            ];
        }

        return [
            'success' => false,
            'is_simulated' => false,
            'message' => $gatewayErrorMessage
                ? "ICICI Gateway Error: {$gatewayErrorMessage}"
                : 'Unable to initiate payment with ICICI Gateway. Please verify credentials.',
        ];
    }

    /**
     * Check transaction status independently with ICICI Bank PG (STATUS command).
     */
    public function checkStatus(string $merchantTxnNo, string $originalTxnNo): array
    {
        $merchantId = $this->config['merchant_id'] ?? '100000000007164';
        $aggregatorId = $this->config['aggregator_id'] ?? 'A100000000007164';
        $statusUrl = $this->config['api']['status'] ?? 'https://pgpayuat.icicibank.com/tsp/pg/api/command';
        if (!str_contains($statusUrl, 'reqType=')) {
            $statusUrl .= (str_contains($statusUrl, '?') ? '&' : '?') . 'reqType=JSON';
        }

        $data = [
            'merchantId'      => $merchantId,
            'merchantTxnNo'   => $merchantTxnNo,
            'originalTxnNo'   => $originalTxnNo,
            'transactionType' => 'STATUS',
        ];
        if (!empty($aggregatorId)) {
            $data['aggregatorID'] = $aggregatorId;
        }

        $data['secureHash'] = $this->generateSecureHash($data);

        try {
            $ch = curl_init($statusUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data, JSON_UNESCAPED_SLASHES));
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($ch, CURLOPT_TIMEOUT, 8);
            if (app()->environment('local')) {
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);
            }
            $response = curl_exec($ch);
            $curlError = curl_error($ch);
            curl_close($ch);

            if ($response && !$curlError) {
                $decoded = json_decode($response, true);
                if (is_array($decoded)) {
                    return $decoded;
                }
                return ['raw' => $response];
            }
        } catch (Exception $e) {
            Log::warning('ICICI PG checkStatus error: ' . $e->getMessage());
        }

        return ['status' => 'UNREACHABLE', 'message' => 'Status query could not reach gateway.'];
    }

    /**
     * Generate a dynamic ICICI UPI Payment QR (UPIQR) for a specific order reference & amount.
     * Matches ICICI_PG_Initiate_Sale_API Section 1.5 (application/x-www-form-urlencoded).
     */
    public function generateQr(
        string $merchantRefNo,
        float|string $amount,
        string $emailId = 'client@logiclabz.com',
        bool $simulateIfUnreachable = true
    ): array {
        $merchantId = $this->config['merchant_id'] ?? '100000000007164';
        $aggregatorId = $this->config['aggregator_id'] ?? 'A100000000007164';
        $qrUrl = $this->config['api']['generate_qr'] ?? 'https://pgpayuat.icicibank.com/tsp/pg/api/generateQR';

        date_default_timezone_set(config('icici.timezone', 'Asia/Kolkata'));
        $formattedAmount = number_format((float) $amount, 2, '.', '');

        $data = [
            'amount'        => $formattedAmount,
            'currency'      => '356',
            'emailID'       => $emailId ?: 'client@logiclabz.com',
            'merchantId'    => $merchantId,
            'merchantRefNo' => $merchantRefNo,
            'requestType'   => 'UPIQR',
        ];
        if (!empty($aggregatorId)) {
            $data['aggregatorID'] = $aggregatorId;
        }

        $data['secureHash'] = $this->generateSecureHash($data);
        $gatewayError = null;

        try {
            $ch = curl_init($qrUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($data));
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/x-www-form-urlencoded']);
            curl_setopt($ch, CURLOPT_TIMEOUT, 8);
            if (app()->environment('local')) {
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);
            }

            $response = curl_exec($ch);
            $curlError = curl_error($ch);
            curl_close($ch);

            if ($response && !$curlError) {
                $decoded = json_decode($response, true);
                $upiQr = $decoded['respBody']['upiQR'] ?? null;

                if (!empty($upiQr)) {
                    $expiresAt = null;
                    if (!empty($decoded['respBody']['expiry'])) {
                        $rawExpiry = trim((string) $decoded['respBody']['expiry']);
                        if (ctype_digit($rawExpiry) && (int) $rawExpiry > 0) {
                            $expiresAt = now()->addMinutes((int) $rawExpiry)->toIso8601String();
                        } else {
                            $parsed = \DateTime::createFromFormat('d/m/Y H:i:s', $rawExpiry);
                            $expiresAt = $parsed ? $parsed->format('c') : null;
                        }
                    }

                    return [
                        'success' => true,
                        'is_simulated' => false,
                        'merchant_ref_no' => $merchantRefNo,
                        'amount' => $formattedAmount,
                        'upi_qr' => $upiQr,
                        'bharat_qr' => $decoded['respBody']['bharatQR'] ?? null,
                        'expires_at' => $expiresAt ?? now()->addMinutes(30)->toIso8601String(),
                        'raw_response' => $decoded,
                    ];
                }

                $gatewayError = $decoded['respHeader']['desc']
                    ?? $decoded['responseDescription']
                    ?? null;
                Log::warning('ICICI PG generateQR unexpected response', ['response' => $decoded]);
            }
        } catch (Exception $e) {
            Log::warning('ICICI PG generateQR network error: ' . $e->getMessage());
        }

        $allowSimulation = $simulateIfUnreachable
            && config('icici.simulate_fallback', true)
            && app()->environment('local');

        if ($allowSimulation) {
            $encodedRef = rawurlencode($merchantRefNo);
            $simulatedUpi = "upi://pay?pa=logiclabz@icici&pn=LogicLabz%20Software&am={$formattedAmount}&cu=INR&tr={$encodedRef}&tn=Invoice%20{$encodedRef}";

            return [
                'success' => true,
                'is_simulated' => true,
                'merchant_ref_no' => $merchantRefNo,
                'amount' => $formattedAmount,
                'upi_qr' => $simulatedUpi,
                'bharat_qr' => null,
                'expires_at' => now()->addMinutes(30)->toIso8601String(),
                'note' => 'Development sandbox UPI QR generated for local testing.',
            ];
        }

        return [
            'success' => false,
            'is_simulated' => false,
            'message' => $gatewayError
                ? "ICICI QR Error: {$gatewayError}"
                : 'Unable to generate UPI QR via ICICI Gateway.',
        ];
    }
}
