namespace CocAssistant.Api.IntegrationTests;

/// <summary>The Scene read resolves Mention targets in the Keeper notes to their current names (PBI-MEN-001 D2, D3).</summary>
public class SceneMentionApiTests : IClassFixture<IdentityApiFactory>, IAsyncLifetime
{
    private const string KeeperOid = "mention-keeper";
    private const string HarveyOid = "mention-harvey";
    private const string LucyOid = "mention-lucy";
    private const string CyOid = "mention-cy";

    private const string Text = "{\"root\":{\"type\":\"root\",\"children\":[{\"type\":\"paragraph\",\"children\":[{\"type\":\"text\",\"text\":\"The door creaks open\"}]}]}}";

    private readonly IdentityApiFactory _factory;

    public SceneMentionApiTests(IdentityApiFactory factory) => _factory = factory;

    public Task InitializeAsync() => ResetDatabaseAsync(_factory);

    public Task DisposeAsync() => Task.CompletedTask;

    private static string ScenesUri(Guid campaignId, Guid scenarioId, string suffix = "") =>
        $"/api/campaigns/{campaignId}/scenarios/{scenarioId}/scenes{suffix}";

    private static string NotesUri(Guid campaignId, Guid scenarioId, Guid sceneId) => ScenesUri(campaignId, scenarioId, $"/{sceneId}/keeper-notes");

    private static JsonElement Json(string json) => JsonDocument.Parse(json).RootElement.Clone();

    private static string Mention(string targetType, Guid targetId, string name, string? ownerType = null, Guid? ownerId = null)
    {
        var owner = ownerType is null ? string.Empty : $",\"ownerType\":\"{ownerType}\",\"ownerId\":\"{ownerId}\"";
        return $"{{\"type\":\"mention\",\"version\":1,\"targetType\":\"{targetType}\",\"targetId\":\"{targetId}\",\"lastKnownName\":\"{name}\"{owner}}}";
    }

    private static string Notes(params string[] children) =>
        $"{{\"root\":{{\"type\":\"root\",\"children\":[{{\"type\":\"paragraph\",\"children\":[{string.Join(",", children)}]}}]}}}}";

    private static async Task<Guid> CreateScenarioAsync(HttpClient client, Guid campaignId, string oid)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, $"/api/campaigns/{campaignId}/scenarios", oid, new { title = "The Haunting" }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ScenarioResponse>())!.Id;
    }

    private static async Task<Guid> CreateSceneAsync(HttpClient client, Guid campaignId, Guid scenarioId, string oid, string title)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, ScenesUri(campaignId, scenarioId), oid, new { title }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<SceneResponse>())!.Id;
    }

    private static async Task<Guid> CreateHumanNpcAsync(HttpClient client, Guid campaignId, string oid, string name)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Post, $"/api/campaigns/{campaignId}/human-npcs", oid, new { name, age = 62 }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> CreateSceneHandoutAsync(HttpClient client, Guid campaignId, Guid scenarioId, Guid sceneId, string oid, string title)
    {
        var response = await client.SendAsync(BuildRequest(
            HttpMethod.Post, ScenesUri(campaignId, scenarioId, $"/{sceneId}/handouts"), oid,
            new { kind = "ReadAloud", visibility = "PlayerFacing", title, content = Json(Text) }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task SaveNotesAsync(HttpClient client, Guid campaignId, Guid scenarioId, Guid sceneId, string oid, string notes)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Put, NotesUri(campaignId, scenarioId, sceneId), oid, new { keeperNotes = Json(notes), notesVersion = 0 }));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<JsonElement> GetSceneAsync(HttpClient client, Guid campaignId, Guid scenarioId, Guid sceneId, string oid)
    {
        var response = await client.SendAsync(BuildRequest(HttpMethod.Get, ScenesUri(campaignId, scenarioId, $"/{sceneId}"), oid));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    [Fact]
    public async Task Given_a_scene_with_mentions_When_read_Then_each_resolves_to_its_current_name_with_its_owner()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, HarveyOid);
        var harveyId = await CreateApprovedAsync(client, campaignId, KeeperOid, HarveyOid, "Harvey Walters");
        var knottId = await CreateHumanNpcAsync(client, campaignId, KeeperOid, "Mr. Knott");
        var itemId = (await CreateItemAsync(client, campaignId, KeeperOid)).GetProperty("id").GetGuid();
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        var doorId = await CreateSceneHandoutAsync(client, campaignId, scenarioId, sceneId, KeeperOid, "The front door");

        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(
            Mention("Investigator", harveyId, "Harvey Walters"),
            Mention("HumanNpc", knottId, "Mr. Knott"),
            Mention("Item", itemId, "The diary"),
            Mention("Handout", doorId, "The front door", "Scene", sceneId)));

        var scene = await GetSceneAsync(client, campaignId, scenarioId, sceneId, KeeperOid);

        Assert.Equal([], scene.GetProperty("investigatorsPresent").EnumerateArray().ToList());
        var mentions = scene.GetProperty("keeperNotesMentions").EnumerateArray().ToList();
        Assert.Equal(
            ["Investigator", "HumanNpc", "Item", "Handout"],
            mentions.Select(mention => mention.GetProperty("targetType").GetString()).ToList());
        Assert.Equal(
            ["Harvey Walters", "Mr. Knott", "Walter Corbitt's diary", "The front door"],
            mentions.Select(mention => mention.GetProperty("name").GetString()).ToList());
        var handout = mentions.Single(mention => mention.GetProperty("targetType").GetString() == "Handout");
        Assert.Equal("Scene", handout.GetProperty("ownerType").GetString());
        Assert.Equal(sceneId, handout.GetProperty("ownerId").GetGuid());
        Assert.Equal(scenarioId, handout.GetProperty("ownerScenarioId").GetGuid());
        Assert.Equal(JsonValueKind.Null, mentions[0].GetProperty("ownerType").ValueKind);
        Assert.Equal(JsonValueKind.Null, mentions[0].GetProperty("ownerScenarioId").ValueKind);
    }

    [Fact]
    public async Task Given_a_renamed_item_When_read_Then_its_mention_shows_the_new_name()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        var itemId = (await CreateItemAsync(client, campaignId, KeeperOid, "Old diary")).GetProperty("id").GetGuid();
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("Item", itemId, "Old diary")));

        var renamed = await client.SendAsync(BuildRequest(HttpMethod.Put, $"/api/campaigns/{campaignId}/items/{itemId}", KeeperOid, ItemBody("Walter Corbitt's diary")));
        Assert.Equal(HttpStatusCode.OK, renamed.StatusCode);

        var scene = await GetSceneAsync(client, campaignId, scenarioId, sceneId, KeeperOid);
        Assert.Equal("Walter Corbitt's diary", scene.GetProperty("keeperNotesMentions")[0].GetProperty("name").GetString());
    }

    [Fact]
    public async Task Given_a_deleted_profile_When_read_Then_its_mention_resolves_to_null()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        var knottId = await CreateHumanNpcAsync(client, campaignId, KeeperOid, "Mr. Knott");
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "Meeting Knott");
        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("HumanNpc", knottId, "Mr. Knott")));

        var deleted = await client.SendAsync(BuildRequest(HttpMethod.Delete, $"/api/campaigns/{campaignId}/human-npcs/{knottId}", KeeperOid));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        var scene = await GetSceneAsync(client, campaignId, scenarioId, sceneId, KeeperOid);
        var mention = scene.GetProperty("keeperNotesMentions").EnumerateArray().Single();
        Assert.Equal(JsonValueKind.Null, mention.GetProperty("name").ValueKind);
        Assert.Contains("Mr. Knott", scene.GetProperty("keeperNotes").GetRawText());
    }

    [Fact]
    public async Task Given_a_mention_of_another_campaigns_handout_When_read_Then_the_name_and_scenario_are_null()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        var otherCampaignId = (await CreateCampaignAsync(client, KeeperOid + "-b")).Id;
        var otherScenarioId = await CreateScenarioAsync(client, otherCampaignId, KeeperOid + "-b");
        var otherSceneId = await CreateSceneAsync(client, otherCampaignId, otherScenarioId, KeeperOid + "-b", "The Cellar");
        var foreignId = await CreateSceneHandoutAsync(client, otherCampaignId, otherScenarioId, otherSceneId, KeeperOid + "-b", "Coroner's report");
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("Handout", foreignId, "Coroner's report", "Scene", otherSceneId)));

        var scene = await GetSceneAsync(client, campaignId, scenarioId, sceneId, KeeperOid);
        var mention = scene.GetProperty("keeperNotesMentions").EnumerateArray().Single();
        Assert.Equal(JsonValueKind.Null, mention.GetProperty("name").ValueKind);
        Assert.Equal(JsonValueKind.Null, mention.GetProperty("ownerScenarioId").ValueKind);
    }

    [Fact]
    public async Task Given_a_mention_of_another_campaigns_item_When_read_Then_the_name_is_null_and_no_foreign_name_leaks()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        var otherCampaignId = (await CreateCampaignAsync(client, KeeperOid + "-b")).Id;
        var foreignId = (await CreateItemAsync(client, otherCampaignId, KeeperOid + "-b", "Foreign Idol")).GetProperty("id").GetGuid();
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("Item", foreignId, "Foreign Idol")));

        var renamed = await client.SendAsync(BuildRequest(HttpMethod.Put, $"/api/campaigns/{otherCampaignId}/items/{foreignId}", KeeperOid + "-b", ItemBody("Renamed Foreign Idol")));
        Assert.Equal(HttpStatusCode.OK, renamed.StatusCode);

        var response = await client.SendAsync(BuildRequest(HttpMethod.Get, ScenesUri(campaignId, scenarioId, $"/{sceneId}"), KeeperOid));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();

        using var scene = JsonDocument.Parse(body);
        Assert.Equal(JsonValueKind.Null, scene.RootElement.GetProperty("keeperNotesMentions").EnumerateArray().Single().GetProperty("name").ValueKind);
        Assert.DoesNotContain("Renamed Foreign Idol", body);
    }

    [Fact]
    public async Task Given_an_Active_Scene_with_a_Handout_revealed_to_two_of_three_present_When_the_Keeper_reads_the_Scene_Then_the_Handout_Mention_has_revealedToPresentCount_2()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, HarveyOid);
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, LucyOid);
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, CyOid);
        var harveyId = await CreateApprovedAsync(client, campaignId, KeeperOid, HarveyOid, "Harvey Walters");
        var lucyId = await CreateApprovedAsync(client, campaignId, KeeperOid, LucyOid, "Lucy Ward");
        var cyId = await CreateApprovedAsync(client, campaignId, KeeperOid, CyOid, "Cy Hart");
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        var handoutId = await CreateSceneHandoutAsync(client, campaignId, scenarioId, sceneId, KeeperOid, "Diary page");

        var started = await client.SendAsync(BuildRequest(
            HttpMethod.Post, $"/api/campaigns/{campaignId}/scenes/{sceneId}/start", KeeperOid,
            new { presentInvestigatorIds = new[] { harveyId, lucyId, cyId }, finishActiveScene = false }));
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);

        var revealed = await client.SendAsync(BuildRequest(
            HttpMethod.Post, $"/api/campaigns/{campaignId}/active-scene/reveals", KeeperOid,
            new { subject = new { type = "Handout", id = handoutId }, investigatorIds = new[] { harveyId, lucyId } }));
        Assert.Equal(HttpStatusCode.OK, revealed.StatusCode);

        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("Handout", handoutId, "Diary page", "Scene", sceneId)));

        var scene = await GetSceneAsync(client, campaignId, scenarioId, sceneId, KeeperOid);
        var mention = scene.GetProperty("keeperNotesMentions").EnumerateArray().Single();
        Assert.Equal("Diary page", mention.GetProperty("name").GetString());
        Assert.Equal(2, mention.GetProperty("revealedToPresentCount").GetInt32());
    }

    [Fact]
    public async Task Given_a_Prepared_Scene_When_the_Keeper_reads_the_Scene_Then_the_Handout_Mention_has_no_Reveal_count()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        var handoutId = await CreateSceneHandoutAsync(client, campaignId, scenarioId, sceneId, KeeperOid, "Diary page");
        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("Handout", handoutId, "Diary page", "Scene", sceneId)));

        var scene = await GetSceneAsync(client, campaignId, scenarioId, sceneId, KeeperOid);
        var mention = scene.GetProperty("keeperNotesMentions").EnumerateArray().Single();
        Assert.Equal("Diary page", mention.GetProperty("name").GetString());
        Assert.Equal(JsonValueKind.Null, mention.GetProperty("revealedToPresentCount").ValueKind);
    }

    [Fact]
    public async Task Given_a_Player_When_reading_the_Scene_Then_the_Scene_is_not_found()
    {
        var client = _factory.CreateClient();
        var campaignId = (await CreateCampaignAsync(client, KeeperOid)).Id;
        await JoinAsPlayerAsync(client, campaignId, KeeperOid, HarveyOid);
        var scenarioId = await CreateScenarioAsync(client, campaignId, KeeperOid);
        var sceneId = await CreateSceneAsync(client, campaignId, scenarioId, KeeperOid, "The Corbitt House");
        var handoutId = await CreateSceneHandoutAsync(client, campaignId, scenarioId, sceneId, KeeperOid, "Diary page");
        await SaveNotesAsync(client, campaignId, scenarioId, sceneId, KeeperOid, Notes(Mention("Handout", handoutId, "Diary page", "Scene", sceneId)));

        var response = await client.SendAsync(BuildRequest(HttpMethod.Get, ScenesUri(campaignId, scenarioId, $"/{sceneId}"), HarveyOid));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
