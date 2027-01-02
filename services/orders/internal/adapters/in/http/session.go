package httpapi

import (
	"errors"
	"strings"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
	"github.com/golang-jwt/jwt/v5"
)

var errInvalidSession = errors.New("invalid session")
var errAuthenticationUnavailable = errors.New("authentication unavailable")

type CustomerSessions struct {
	key    []byte
	parser *jwt.Parser
}

func NewCustomerSessions(secret string) (*CustomerSessions, error) {
	if secret == "" {
		return nil, nil
	}
	if len(secret) < 32 {
		return nil, errors.New("JWT_SECRET must be at least 32 bytes")
	}

	return &CustomerSessions{
		key: []byte(secret),
		parser: jwt.NewParser(
			jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
			jwt.WithIssuer("pedeo-users"), jwt.WithAudience("pedeo-api"),
			jwt.WithExpirationRequired(), jwt.WithIssuedAt(),
		),
	}, nil
}

func (s *CustomerSessions) customerID(authorization []string) (*string, error) {
	if len(authorization) == 0 {
		return nil, nil
	}
	scheme, raw, _ := strings.Cut(authorization[0], " ")
	if len(authorization) != 1 || !strings.EqualFold(scheme, "Bearer") || raw == "" {
		return nil, errInvalidSession
	}
	if s == nil {
		return nil, errAuthenticationUnavailable
	}

	var claims jwt.RegisteredClaims
	token, err := s.parser.ParseWithClaims(raw, &claims, func(*jwt.Token) (any, error) {
		return s.key, nil
	})
	if err != nil || token.Header["typ"] != "JWT" || claims.IssuedAt == nil || !domain.ValidUUID(claims.Subject) {
		return nil, errInvalidSession
	}

	return &claims.Subject, nil
}
