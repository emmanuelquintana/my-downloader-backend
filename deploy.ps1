$PROJECT_ID="gen-lang-client-0772795227"
$REGION="us-central1"
$REPO="downloader-repo"
$SERVICE="backend-downloader"
$TAG="v1"


gcloud auth login
gcloud config set project $PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com cloudresourcemanager.googleapis.com

gcloud artifacts repositories create $REPO `
  --repository-format=docker `
  --location=$REGION `
  --description="Docker images for downloader"

gcloud auth configure-docker "$REGION-docker.pkg.dev"

$IMAGE="$REGION-docker.pkg.dev/$PROJECT_ID/$REPO/$SERVICE`:$TAG"
gcloud builds submit --tag $IMAGE .

gcloud run deploy $SERVICE `
  --image $IMAGE `
  --region $REGION `
  --platform managed `
  --allow-unauthenticated `
  --set-env-vars "CORS_ORIGINS=https://my-downloader-peach.vercel.app" `
  --memory 2Gi `
  --cpu 2 `
  --timeout 3600 `
  --concurrency 1
