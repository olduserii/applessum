package main

/*
#include <stdlib.h>
*/
import "C"

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unsafe"

	"github.com/hyperion-cs/appleseum/applekit"
	"github.com/hyperion-cs/appleseum/applekit/ipa"
	"go.yaml.in/yaml/v3"
)

const storeIndexArchiveURL = "https://github.com/hyperion-cs/appleseum-store/releases/latest/download/index.v2.zip"

type savedSessionEnvelope struct {
	OwnerId    string                     `json:"ownerId"`
	Account    applekit.Account           `json:"account"`
	Parameters applekit.SessionParameters `json:"parameters"`
	Secrets    applekit.SessionSecrets    `json:"secrets"`
}

type jsonResponse struct {
	Ok      bool   `json:"ok"`
	Code    string `json:"code,omitempty"`
	Error   string `json:"error,omitempty"`
	Data    any    `json:"data,omitempty"`
	Session any    `json:"session,omitempty"`
}

type purchaseDTO struct {
	Id          int64  `json:"id"`
	Name        string `json:"name"`
	PurchasedAt string `json:"purchasedAt"`
	ArtworkUrl  string `json:"artworkUrl"`
	Size        *int64 `json:"size,omitempty"`
	Delisted    bool   `json:"delisted"`
}

type versionListDTO struct {
	Ids    []string `json:"ids"`
	Latest string   `json:"latest"`
}

type ipaDetailsDTO struct {
	BundleId         string `json:"bundleId"`
	DisplayName      string `json:"displayName"`
	Version          string `json:"version"`
	Build            string `json:"build"`
	MinimumOs        string `json:"minimumOs"`
	VersionId        string `json:"versionId"`
	ArtistName       string `json:"artistName"`
	ItemId           int64  `json:"itemId"`
	SizeBytes        int64  `json:"sizeBytes"`
	Sha256           string `json:"sha256"`
	MetadataPrivacy  string `json:"metadataPrivacy"`
	PortableManifest string `json:"portableManifest"`
	SinfCount        int    `json:"sinfCount"`
	CryptId          int    `json:"cryptId"`
}

// Minimal YAML schema matching backend/internal/storeindex/types.go (format v2).
type storeIndexYAML struct {
	Version    uint64 `yaml:"version"`
	ReleaseId  string `yaml:"releaseId"`
	Store      struct {
		Id       string `yaml:"id"`
		Name     string `yaml:"name"`
		FilesUrl string `yaml:"filesUrl"`
	} `yaml:"store"`
	Categories []struct {
		Id   string            `yaml:"id"`
		Name map[string]string `yaml:"name"`
	} `yaml:"categories"`
	Tags []struct {
		Id    string            `yaml:"id"`
		Name  map[string]string `yaml:"name"`
		Color string            `yaml:"color"`
	} `yaml:"tags"`
	Products []struct {
		Id         string   `yaml:"id"`
		Name       string   `yaml:"name"`
		Categories []string `yaml:"categories"`
		Tags       []string `yaml:"tags"`
	} `yaml:"products"`
	Bundles []struct {
		Id            string   `yaml:"id"`
		ProductId     string   `yaml:"productId"`
		AppStoreId    uint64   `yaml:"appStoreId"`
		Name          string   `yaml:"name"`
		DeveloperName string   `yaml:"developerName"`
		Categories    []string `yaml:"categories"`
		Tags          []string `yaml:"tags"`
		Versions      []struct {
			Version     string `yaml:"version"`
			Build       string `yaml:"build"`
			MinOs       string `yaml:"minOs"`
			PublishedAt string `yaml:"publishedAt"`
			File        struct {
				Path   string `yaml:"path"`
				Size   uint64 `yaml:"size"`
				Sha256 string `yaml:"sha256"`
			} `yaml:"file"`
		} `yaml:"versions"`
	} `yaml:"bundles"`
}

type storeAppDTO struct {
	BundleId      string `json:"bundleId"`
	Name          string `json:"name"`
	ProductName   string `json:"productName"`
	DeveloperName string `json:"developerName"`
	AppStoreId    uint64 `json:"appStoreId"`
	Category      string `json:"category"`
	Version       string `json:"version"`
	Build         string `json:"build"`
	MinOs         string `json:"minOs"`
	SizeBytes     uint64 `json:"sizeBytes"`
	Sha256        string `json:"sha256"`
	DownloadUrl   string `json:"downloadUrl"`
	ReleaseId     string `json:"releaseId"`
}

type engineState struct {
	mu      sync.Mutex
	dataDir string
	auth    *applekit.Authenticator
	client  *applekit.Client
}

var engine = &engineState{}

func encodeC(resp jsonResponse) *C.char {
	raw, err := json.Marshal(resp)
	if err != nil {
		return C.CString(`{"ok":false,"code":"marshal_error","error":"failed to encode JSON"}`)
	}
	return C.CString(string(raw))
}

func failCode(err error) string {
	if err == nil {
		return ""
	}
	switch applekit.ClassifyLoginError(err) {
	case applekit.LoginTwoFactorRequired:
		return "two_factor_required"
	case applekit.LoginCredentialsRejected:
		return "credentials_rejected"
	case applekit.LoginPasswordRejected:
		return "password_rejected"
	case applekit.LoginVerificationCodeRejected:
		return "verification_code_rejected"
	case applekit.LoginVerificationExpired:
		return "verification_expired"
	case applekit.LoginDeviceVerificationRequired:
		return "device_verification_required"
	case applekit.LoginUnavailable:
		return "unavailable"
	case applekit.LoginDenied:
		return "denied"
	case applekit.LoginResponseUnexpected:
		return "unexpected_response"
	default:
		if errors.Is(err, applekit.ErrSessionExpired) {
			return "session_expired"
		}
		return "error"
	}
}

func ensureAuthLocked() (*applekit.Authenticator, error) {
	if engine.auth != nil {
		return engine.auth, nil
	}
	if engine.dataDir == "" {
		return nil, errors.New("engine not initialized")
	}
	if err := os.MkdirAll(engine.dataDir, 0o700); err != nil {
		return nil, err
	}
	statePath := filepath.Join(engine.dataDir, "apple-device.json")
	auth, err := applekit.NewAuthenticator(applekit.AuthenticatorOptions{
		StatePath: statePath,
	})
	if err != nil {
		return nil, err
	}
	engine.auth = auth
	return auth, nil
}

func buildEnvelope(c *applekit.Client) (savedSessionEnvelope, error) {
	secrets, err := c.SessionSecrets()
	if err != nil {
		return savedSessionEnvelope{}, err
	}
	return savedSessionEnvelope{
		OwnerId:    c.OwnerId(),
		Account:    c.Account(),
		Parameters: c.SessionParameters(),
		Secrets:    secrets,
	}, nil
}

func sha256File(path string) (string, int64, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", 0, err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return "", 0, err
	}
	return hex.EncodeToString(h.Sum(nil)), n, nil
}

//export Appleseum_Free
func Appleseum_Free(ptr *C.char) {
	if ptr != nil {
		C.free(unsafe.Pointer(ptr))
	}
}

//export Appleseum_Init
func Appleseum_Init(dataDir *C.char) *C.char {
	engine.mu.Lock()
	defer engine.mu.Unlock()

	engine.dataDir = C.GoString(dataDir)
	if _, err := ensureAuthLocked(); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "init_failed", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true})
}

//export Appleseum_SignIn
func Appleseum_SignIn(emailC, passwordC, codeC *C.char) *C.char {
	engine.mu.Lock()
	auth, err := ensureAuthLocked()
	engine.mu.Unlock()
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "init_failed", Error: err.Error()})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	client, err := auth.SignIn(ctx, C.GoString(emailC), C.GoString(passwordC), C.GoString(codeC))
	if err != nil {
		return encodeC(jsonResponse{
			Ok:    false,
			Code:  failCode(err),
			Error: err.Error(),
		})
	}

	env, err := buildEnvelope(client)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_encode_failed", Error: err.Error()})
	}

	engine.mu.Lock()
	engine.client = client
	engine.mu.Unlock()

	return encodeC(jsonResponse{
		Ok:      true,
		Data:    env.Account,
		Session: env,
	})
}

//export Appleseum_RestoreSession
func Appleseum_RestoreSession(sessionJSON *C.char) *C.char {
	engine.mu.Lock()
	auth, err := ensureAuthLocked()
	engine.mu.Unlock()
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "init_failed", Error: err.Error()})
	}

	var env savedSessionEnvelope
	if err := json.Unmarshal([]byte(C.GoString(sessionJSON)), &env); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_session", Error: err.Error()})
	}

	client, err := auth.OpenSession(env.Account, env.OwnerId, env.Parameters, env.Secrets, nil)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "restore_failed", Error: err.Error()})
	}

	engine.mu.Lock()
	engine.client = client
	engine.mu.Unlock()

	return encodeC(jsonResponse{Ok: true, Data: client.Account()})
}

//export Appleseum_SignOut
func Appleseum_SignOut() *C.char {
	engine.mu.Lock()
	defer engine.mu.Unlock()

	if engine.auth != nil {
		engine.auth.CancelVerification()
	}
	if engine.client != nil {
		engine.client.ForgetSecrets()
		engine.client = nil
	}
	return encodeC(jsonResponse{Ok: true})
}

//export Appleseum_ListCatalog
func Appleseum_ListCatalog() *C.char {
	engine.mu.Lock()
	client := engine.client
	engine.mu.Unlock()
	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
	defer cancel()

	apps, err := client.Catalog(ctx, nil)
	if err != nil {
		if applekit.IsPurchaseHistoryAuthentication(err) {
			return encodeC(jsonResponse{Ok: false, Code: "purchase_auth_required", Error: err.Error()})
		}
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}

	out := make([]purchaseDTO, 0, len(apps))
	for _, a := range apps {
		out = append(out, purchaseDTO{
			Id:          a.Id,
			Name:        a.Name,
			PurchasedAt: a.PurchasedAt,
			ArtworkUrl:  a.ArtworkUrl,
			Size:        a.Size,
			Delisted:    a.Delisted,
		})
	}
	return encodeC(jsonResponse{Ok: true, Data: out})
}

//export Appleseum_ListVersions
func Appleseum_ListVersions(appId C.longlong) *C.char {
	engine.mu.Lock()
	client := engine.client
	engine.mu.Unlock()
	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	ids, latest, err := client.Versions(ctx, int64(appId))
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: versionListDTO{Ids: ids, Latest: latest}})
}

//export Appleseum_DownloadIPA
func Appleseum_DownloadIPA(appId C.longlong, versionIdC, outPathC *C.char) *C.char {
	engine.mu.Lock()
	client := engine.client
	auth := engine.auth
	engine.mu.Unlock()
	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
	defer cancel()

	outPath := C.GoString(outPathC)
	if err := os.MkdirAll(filepath.Dir(outPath), 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	finalPath, err := client.Download(ctx, int64(appId), C.GoString(versionIdC), outPath, nil)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}
	if auth != nil {
		_ = auth.SaveRegistration(client)
	}
	return encodeC(jsonResponse{Ok: true, Data: finalPath})
}

//export Appleseum_InspectIPA
func Appleseum_InspectIPA(pathC *C.char) *C.char {
	path := C.GoString(pathC)
	details, err := ipa.InspectDetails(path)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}
	sha, size, err := sha256File(path)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	name := details.Metadata.Name
	if name == "" {
		name = details.ItemName
	}
	if name == "" {
		name = strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	}

	dto := ipaDetailsDTO{
		BundleId:         details.Metadata.Bundle,
		DisplayName:      name,
		Version:          details.Metadata.DisplayVersion,
		Build:            details.Metadata.Version,
		MinimumOs:        details.Metadata.MinimumOs,
		VersionId:        details.Metadata.VersionId,
		ArtistName:       details.ArtistName,
		ItemId:           details.ItemId,
		SizeBytes:        size,
		Sha256:           sha,
		MetadataPrivacy:  string(details.MetadataPrivacy),
		PortableManifest: string(details.PortableManifest),
		SinfCount:        len(details.Sinfs),
		CryptId:          details.CodeSign.CryptId,
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_UnbindIPA
func Appleseum_UnbindIPA(srcPathC, dstPathC *C.char) *C.char {
	src := C.GoString(srcPathC)
	dst := C.GoString(dstPathC)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	_, err := ipa.RepackIpa(ctx, src, dst, ipa.RepackOptions{
		CleanMetadata: true,
		NormalizeZip:  true,
		AllowInPlace:  src == dst,
	})
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: err.Error()})
	}
	return Appleseum_InspectIPA(dstPathC)
}

//export Appleseum_FetchStoreIndex
func Appleseum_FetchStoreIndex(cacheDirC *C.char) *C.char {
	cacheDir := C.GoString(cacheDirC)
	if err := os.MkdirAll(cacheDir, 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	zipPath := filepath.Join(cacheDir, "index.v2.zip")
	httpClient := &http.Client{Timeout: 45 * time.Second}
	req, _ := http.NewRequest(http.MethodGet, storeIndexArchiveURL, nil)
	req.Header.Set("User-Agent", "Appleseum-StoreClient")

	resp, err := httpClient.Do(req)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "network_error", Error: err.Error()})
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return encodeC(jsonResponse{Ok: false, Code: "http_error", Error: fmt.Sprintf("HTTP %d from appleseum-store", resp.StatusCode)})
	}

	tmp, err := os.Create(zipPath)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	if _, err := io.Copy(tmp, io.LimitReader(resp.Body, 24*1024*1024)); err != nil {
		tmp.Close()
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	tmp.Close()

	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
	}
	defer zr.Close()

	var yamlBytes []byte
	for _, f := range zr.File {
		if f.Name == "index.v2.yaml" || strings.HasSuffix(f.Name, "/index.v2.yaml") {
			rc, err := f.Open()
			if err != nil {
				return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
			}
			yamlBytes, err = io.ReadAll(io.LimitReader(rc, 32*1024*1024))
			rc.Close()
			if err != nil {
				return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
			}
			break
		}
	}
	if len(yamlBytes) == 0 {
		return encodeC(jsonResponse{Ok: false, Code: "missing_index", Error: "index.v2.yaml not found inside index.v2.zip"})
	}

	var idx storeIndexYAML
	if err := yaml.Unmarshal(yamlBytes, &idx); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "yaml_error", Error: err.Error()})
	}

	categories := map[string]string{}
	for _, c := range idx.Categories {
		name := c.Name["ru"]
		if name == "" {
			name = c.Name["en"]
		}
		if name == "" {
			name = c.Id
		}
		categories[c.Id] = name
	}

	products := map[string]string{}
	for _, p := range idx.Products {
		products[p.Id] = p.Name
	}

	filesRoot := strings.TrimRight(idx.Store.FilesUrl, "/")
	out := make([]storeAppDTO, 0, len(idx.Bundles))
	for _, b := range idx.Bundles {
		if len(b.Versions) == 0 {
			continue
		}
		latest := b.Versions[len(b.Versions)-1]
		catName := ""
		if len(b.Categories) > 0 {
			catName = categories[b.Categories[0]]
		}
		relPath := strings.TrimLeft(latest.File.Path, "/")
		dlURL := ""
		if filesRoot != "" && relPath != "" {
			dlURL = filesRoot + "/" + relPath
		}
		out = append(out, storeAppDTO{
			BundleId:      b.Id,
			Name:          b.Name,
			ProductName:   products[b.ProductId],
			DeveloperName: b.DeveloperName,
			AppStoreId:    b.AppStoreId,
			Category:      catName,
			Version:       latest.Version,
			Build:         latest.Build,
			MinOs:         latest.MinOs,
			SizeBytes:     latest.File.Size,
			Sha256:        latest.File.Sha256,
			DownloadUrl:   dlURL,
			ReleaseId:     idx.ReleaseId,
		})
	}

	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})

	return encodeC(jsonResponse{Ok: true, Data: out})
}

func main() {}
