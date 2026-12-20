from datetime import timedelta
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from users.models import CurrentWork, Students_documents, User
from users.views import MAX_OTP_ATTEMPTS, OTP_EXPIRY_MINUTES, _validate_descriptor


@override_settings(
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}
)
class HealthAndSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_check_minimal_payload(self):
        res = self.client.get('/')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data['status'], 'healthy')
        self.assertNotIn('database', data)
        self.assertNotIn('resend_key_configured', data)

    def test_test_email_endpoint_removed(self):
        res = self.client.get('/test-email/')
        self.assertEqual(res.status_code, 404)

    def test_validate_descriptor_rejects_bool_and_nonfinite(self):
        self.assertTrue(_validate_descriptor([0.1] * 128))
        self.assertFalse(_validate_descriptor([True] * 128))
        self.assertFalse(_validate_descriptor([float('nan')] * 128))
        self.assertFalse(_validate_descriptor([float('inf')] * 128))
        self.assertFalse(_validate_descriptor([0.1] * 127))


@override_settings(
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    REST_FRAMEWORK={
        'DEFAULT_AUTHENTICATION_CLASSES': ['rest_framework.authentication.TokenAuthentication'],
        'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated'],
        'DEFAULT_THROTTLE_CLASSES': [],
        'DEFAULT_THROTTLE_RATES': {'anon': '1000/min', 'user': '1000/min', 'otp': '1000/min'},
    },
)
class AuthAndDocumentTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.password = 'Str0ngPass!2026'
        self.descriptor = [0.25] * 128
        throttle_patcher = patch('users.views.OtpRateThrottle.allow_request', return_value=True)
        throttle_patcher.start()
        self.addCleanup(throttle_patcher.stop)

    @patch('users.views._send_email_async')
    def test_registration_and_otp_lockout(self, mock_email):
        res = self.client.post('/user/create', {'email': 'student@example.com'}, format='json')
        self.assertTrue(res.json()['status'])
        mock_email.assert_called_once()

        # Weak password rejected
        res = self.client.post('/user/verify-otp', {
            'email': 'student@example.com',
            'otp': '0000',
            'name': 'Student',
            'password': '123',
        }, format='json')
        self.assertFalse(res.json()['status'])

        # Wrong OTP locks out after MAX_OTP_ATTEMPTS
        for _ in range(MAX_OTP_ATTEMPTS):
            res = self.client.post('/user/verify-otp', {
                'email': 'student@example.com',
                'otp': '9999',
                'name': 'Student',
                'password': self.password,
            }, format='json')
            self.assertFalse(res.json()['status'])

        self.assertFalse(CurrentWork.objects.filter(email='student@example.com').exists())

    @patch('users.views._send_email_async')
    def test_expired_otp_rejected(self, _mock_email):
        entry = CurrentWork.objects.create(email='exp@example.com', otp='1234')
        CurrentWork.objects.filter(pk=entry.pk).update(
            created_at=timezone.now() - timedelta(minutes=OTP_EXPIRY_MINUTES + 1)
        )
        res = self.client.post('/user/verify-otp', {
            'email': 'exp@example.com',
            'otp': '1234',
            'name': 'Expired User',
            'password': self.password,
        }, format='json')
        self.assertFalse(res.json()['status'])
        self.assertIn('expired', res.json()['message'].lower())

    def test_legacy_login_blocked_and_descriptor_not_leaked(self):
        import json
        User.objects.create_user(
            email='face@example.com',
            password=self.password,
            name='Face User',
            user_id='55550001',
            face_descriptor=json.dumps(self.descriptor),
        )
        legacy = self.client.post('/user/login', {
            'email': 'face@example.com',
            'password': self.password,
        }, format='json')
        self.assertEqual(legacy.status_code, 403)

        creds = self.client.post('/user/verify-credentials', {
            'email': 'face@example.com',
            'password': self.password,
        }, format='json')
        data = creds.json()
        self.assertTrue(data['status'])
        self.assertTrue(data['has_face'])
        self.assertNotIn('registered_descriptor', data)

    def test_reset_password_revokes_existing_token(self):
        user = User.objects.create_user(
            email='reset@example.com',
            password=self.password,
            name='Reset User',
            user_id='55550002',
        )
        old_token = Token.objects.create(user=user)
        CurrentWork.objects.create(email='reset@example.com', otp='4321')

        res = self.client.post('/user/reset-password', {
            'email': 'reset@example.com',
            'otp': '4321',
            'new_password': 'NewStr0ngPass!2026',
        }, format='json')
        self.assertTrue(res.json()['status'])
        self.assertFalse(Token.objects.filter(key=old_token.key).exists())

    def test_upload_validation_rejects_bad_extension(self):
        user = User.objects.create_user(
            email='doc@example.com',
            password=self.password,
            name='Doc User',
            user_id='55550003',
        )
        token = Token.objects.create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

        bad_file = SimpleUploadedFile('malware.exe', b'MZ...', content_type='application/octet-stream')
        res = self.client.post('/user/upload-document', {'title': 'Bad', 'document': bad_file})
        self.assertFalse(res.json()['status'])
        self.assertIn('Unsupported file type', res.json()['message'])

    def test_report_spoof_attaches_inline_mime_part(self):
        import base64
        from django.core import mail

        User.objects.create_user(
            email='victim@example.com',
            password=self.password,
            name='Victim',
            user_id='55550004',
        )
        b64_img = base64.b64encode(b'\xff\xd8\xff\xe0test').decode('ascii')
        res = self.client.post('/user/report-spoof', {
            'email': 'victim@example.com',
            'captured_image': f'data:image/jpeg;base64,{b64_img}',
            'attempt_type': 'face mismatch',
        }, format='json')
        self.assertTrue(res.json()['status'])
        self.assertEqual(len(mail.outbox), 1)
        raw = mail.outbox[0].message().as_string()
        self.assertIn('Content-ID: <spoof_face_capture>', raw)

    def test_universal_email_backend_smtp_fallback_with_mailers(self):
        from django.core.mail import EmailMessage
        from walfo_config.email_backend import UniversalHttpEmailBackend

        msg = EmailMessage(subject='Test', body='Hello', from_email='a@example.com', to=['b@example.com'])
        with patch.dict('os.environ', {'RESEND_API_KEY': '', 'BREVO_API_KEY': ''}, clear=False):
            with patch('walfo_config.email_backend.SmtpEmailBackend.send_messages', return_value=1) as mock_send:
                backend = UniversalHttpEmailBackend(alias='default')
                sent = backend.send_messages([msg])
        self.assertEqual(sent, 1)
        mock_send.assert_called_once()

    def test_universal_email_backend_prefers_brevo_over_resend_sandbox(self):
        from unittest.mock import MagicMock
        from django.core.mail import EmailMessage
        from walfo_config.email_backend import UniversalHttpEmailBackend

        msg = EmailMessage(
            subject='OTP',
            body='Code 1234',
            from_email='Walfo Vault <walfowallet@gmail.com>',
            to=['other@example.com'],
        )
        brevo_resp = MagicMock(status_code=201)
        with patch.dict(
            'os.environ',
            {'RESEND_API_KEY': 're_test', 'RESEND_FROM_EMAIL': '', 'BREVO_API_KEY': 'xkeysib_test'},
            clear=False,
        ):
            with patch('walfo_config.email_backend.requests.post', return_value=brevo_resp) as mock_post:
                backend = UniversalHttpEmailBackend(alias='default')
                sent = backend.send_messages([msg])

        self.assertEqual(sent, 1)
        mock_post.assert_called_once()
        call_args = mock_post.call_args
        self.assertEqual(call_args.args[0], 'https://api.brevo.com/v3/smtp/email')
        self.assertEqual(call_args.kwargs['json']['sender'], {'email': 'walfowallet@gmail.com', 'name': 'Walfo Vault'})

    def test_universal_email_backend_uses_custom_resend_domain_and_falls_back_to_brevo(self):
        from unittest.mock import MagicMock
        from django.core.mail import EmailMessage
        from walfo_config.email_backend import UniversalHttpEmailBackend

        msg = EmailMessage(subject='OTP', body='Code 1234', from_email='walfowallet@gmail.com', to=['other@example.com'])
        resend_403 = MagicMock(status_code=403, text='forbidden')
        brevo_201 = MagicMock(status_code=201)
        with patch.dict(
            'os.environ',
            {
                'RESEND_API_KEY': 're_test',
                'RESEND_FROM_EMAIL': 'Walfo <noreply@walfo.example.com>',
                'BREVO_API_KEY': 'xkeysib_test',
            },
            clear=False,
        ):
            with patch('walfo_config.email_backend.requests.post', side_effect=[resend_403, brevo_201]) as mock_post:
                backend = UniversalHttpEmailBackend(alias='default')
                sent = backend.send_messages([msg])

        self.assertEqual(sent, 1)
        self.assertEqual(mock_post.call_count, 2)
        self.assertEqual(mock_post.call_args_list[0].args[0], 'https://api.resend.com/emails')
        self.assertEqual(mock_post.call_args_list[1].args[0], 'https://api.brevo.com/v3/smtp/email')

    @patch('users.views._send_email_async', return_value=False)
    def test_create_user_returns_503_and_cleans_up_otp_when_delivery_fails(self, mock_email):
        res = self.client.post('/user/create', {'email': 'otheruser@example.com'}, format='json')
        self.assertEqual(res.status_code, 503)
        self.assertFalse(res.json()['status'])
        self.assertFalse(CurrentWork.objects.filter(email='otheruser@example.com').exists())
        mock_email.assert_called_once()

    @patch('users.views._send_email_async', return_value=False)
    def test_forgot_password_returns_503_and_cleans_up_otp_when_delivery_fails(self, mock_email):
        User.objects.create_user(
            email='otherreset@example.com',
            password=self.password,
            name='Other {User}',
            user_id='55550009',
        )
        res = self.client.post('/user/forgot-password', {'email': 'otherreset@example.com'}, format='json')
        self.assertEqual(res.status_code, 503)
        self.assertFalse(res.json()['status'])
        self.assertFalse(CurrentWork.objects.filter(email='otherreset@example.com').exists())
        mock_email.assert_called_once()


@override_settings(
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}
)
class SecurityThrottleAndLivenessTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.client = APIClient()
        self.password = 'Str0ngPass!2026'
        self.user = User.objects.create_user(
            email='noface@example.com',
            password=self.password,
            name='No Face User',
            user_id='55550005',
        )

    def test_otp_rate_throttle_enforced_with_auth_token(self):
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

        for _ in range(10):
            res = self.client.post('/user/verify-credentials', {
                'email': 'noface@example.com',
                'password': self.password,
            }, format='json')
            self.assertEqual(res.status_code, 200)

        throttled = self.client.post('/user/verify-credentials', {
            'email': 'noface@example.com',
            'password': self.password,
        }, format='json')
        self.assertEqual(throttled.status_code, 429)

    @patch('users.views._send_email_async')
    def test_liveness_confirmed_string_false_rejected_for_face_registration(self, mock_email):
        descriptor = [0.25] * 128

        res_str_false = self.client.post('/user/verify-face-otp', {
            'email': 'noface@example.com',
            'password': self.password,
            'liveness_confirmed': 'false',
            'face_descriptor': descriptor,
        }, format='json')
        self.assertFalse(res_str_false.json()['status'])
        self.assertEqual(res_str_false.json()['status_code'], 403)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.face_descriptor)
        mock_email.assert_not_called()

        res_bool_true = self.client.post('/user/verify-face-otp', {
            'email': 'noface@example.com',
            'password': self.password,
            'liveness_confirmed': True,
            'face_descriptor': descriptor,
        }, format='json')
        self.assertTrue(res_bool_true.json()['status'])
        self.assertEqual(res_bool_true.json()['status_code'], 200)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.face_descriptor)
        mock_email.assert_called_once()

    @patch('users.views._send_email_async')
    def test_create_user_rejects_invalid_email_format(self, mock_email):
        res = self.client.post('/user/create', {'email': 'not-an-email'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()['status'])
        self.assertIn('valid email', res.json()['message'].lower())
        mock_email.assert_not_called()
