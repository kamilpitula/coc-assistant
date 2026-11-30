namespace CocAssistant.ScenarioPreparation.Infrastructure;

/// <summary>
/// Reads Handouts by id from the single Handouts table (ADR 0020) as two projections, one per owner, each scoped to the
/// Campaign through its owner. Descriptions, content, and files are never read.
/// </summary>
public class EfHandoutDirectory : IHandoutDirectory
{
    private readonly ScenarioPreparationDbContext _dbContext;

    public EfHandoutDirectory(ScenarioPreparationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IReadOnlyList<HandoutIdentity>> ListByIdsAsync(Guid campaignId, IReadOnlyCollection<Guid> handoutIds, CancellationToken cancellationToken)
    {
        var ids = handoutIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return [];
        }

        var sceneHandouts = await _dbContext.Set<Handout>()
            .AsNoTracking()
            .Where(handout => ids.Contains(handout.Id) && handout.SceneId != null)
            .Join(
                _dbContext.Scenes.Where(scene => scene.CampaignId == campaignId),
                handout => handout.SceneId,
                scene => (Guid?)scene.Id,
                (handout, scene) => new { handout.Id, handout.Title, OwnerId = scene.Id, ScenarioId = (Guid?)scene.ScenarioId })
            .ToListAsync(cancellationToken);
        var itemHandouts = await _dbContext.Set<Handout>()
            .AsNoTracking()
            .Where(handout => ids.Contains(handout.Id) && handout.ItemId != null)
            .Join(
                _dbContext.Items.Where(item => item.CampaignId == campaignId),
                handout => handout.ItemId,
                item => (Guid?)item.Id,
                (handout, item) => new { handout.Id, handout.Title, OwnerId = item.Id })
            .ToListAsync(cancellationToken);
        return sceneHandouts
            .Select(row => new HandoutIdentity(row.Id, row.Title, MentionOwnerType.Scene, row.OwnerId, row.ScenarioId))
            .Concat(itemHandouts.Select(row => new HandoutIdentity(row.Id, row.Title, MentionOwnerType.Item, row.OwnerId, null)))
            .ToList();
    }

    public async Task<IReadOnlyList<CampaignHandout>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken)
    {
        var sceneHandouts = await _dbContext.Set<Handout>()
            .AsNoTracking()
            .Where(handout => handout.SceneId != null)
            .Join(
                _dbContext.Scenes.Where(scene => scene.CampaignId == campaignId),
                handout => handout.SceneId,
                scene => (Guid?)scene.Id,
                (handout, scene) => new { handout, scene })
            .Join(
                _dbContext.Scenarios.Where(scenario => scenario.CampaignId == campaignId),
                row => row.scene.ScenarioId,
                scenario => scenario.Id,
                (row, scenario) => new { row.handout.Id, row.handout.Title, row.handout.Kind, row.handout.Visibility, OwnerId = row.scene.Id, OwnerTitle = row.scene.Title, ScenarioTitle = (string?)scenario.Title })
            .ToListAsync(cancellationToken);
        var itemHandouts = await _dbContext.Set<Handout>()
            .AsNoTracking()
            .Where(handout => handout.ItemId != null)
            .Join(
                _dbContext.Items.Where(item => item.CampaignId == campaignId),
                handout => handout.ItemId,
                item => (Guid?)item.Id,
                (handout, item) => new { handout.Id, handout.Title, handout.Kind, handout.Visibility, OwnerId = item.Id, OwnerTitle = item.Name })
            .ToListAsync(cancellationToken);
        return sceneHandouts
            .Select(row => new CampaignHandout(row.Id, row.Title, row.Kind, row.Visibility, MentionOwnerType.Scene, row.OwnerId, row.OwnerTitle, row.ScenarioTitle))
            .Concat(itemHandouts.Select(row => new CampaignHandout(row.Id, row.Title, row.Kind, row.Visibility, MentionOwnerType.Item, row.OwnerId, row.OwnerTitle, null)))
            .OrderBy(handout => handout.Title)
            .ThenBy(handout => handout.Id)
            .ToList();
    }
}
