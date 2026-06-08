'use server'

interface RegistrationState {
  success: boolean;
  message: string;
}

// Internal function to securely grab a new short-lived access token
async function getZohoAccessToken(): Promise<string> {
  const tokenUrl = "https://accounts.zoho.com/oauth/v2/token";
  
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: process.env.ZOHO_CLIENT_ID || "",
    client_secret: process.env.ZOHO_CLIENT_SECRET || "",
    refresh_token: process.env.ZOHO_REFRESH_TOKEN || "",
  });

  const response = await fetch(tokenUrl, {
    method: "POST",
    body: params,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store", // Ensure we do not cache old access tokens
  });

  const data = await response.json();
  
  if (!response.ok || !data.access_token) {
    throw new Error(`Failed to refresh token: ${JSON.stringify(data)}`);
  }

  return data.access_token;
}

// Server Action triggered directly by our Form component
export async function registerZohoLead(
  prevState: RegistrationState | null,
  formData: FormData
): Promise<RegistrationState> {
  
  const firstName = formData.get("firstName") as string;
  const lastName = formData.get("lastName") as string;
  const email = formData.get("email") as string;
  const phone = formData.get("phone") as string;

  // Simple backend validations
  if (!lastName || !email) {
    return { success: false, message: "Last name and email are strictly mandatory fields." };
  }

  try {
    const accessToken = await getZohoAccessToken();
    const domain = process.env.ZOHO_API_DOMAIN || "https://www.zohoapis.com";
    
    // Target the standard Leads Module endpoint in Zoho CRM v7
    const crmUrl = `${domain}/crm/v7/Leads`;

    const payload = {
      data: [
        {
          First_Name: firstName,
          Last_Name: lastName,
          Email: email,
          Phone: phone,
          Lead_Source: "Web Registration Panel"
        }
      ]
    };

    const response = await fetch(crmUrl, {
      method: "POST",
      headers: {
        "Authorization": `Zoho-oauthtoken ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (response.ok && result.data?.[0]?.status === "success") {
      return { success: true, message: "Registration successful! Record pushed to Zoho CRM." };
    } else {
      const errorMsg = result.data?.[0]?.message || "Failed execution constraints.";
      return { success: false, message: `Zoho API Error: ${errorMsg}` };
    }

  } catch (error: any) {
    console.error("Critical Zoho Registration Error:", error);
    return { success: false, message: "Server error encountered during runtime routing." };
  }
}
