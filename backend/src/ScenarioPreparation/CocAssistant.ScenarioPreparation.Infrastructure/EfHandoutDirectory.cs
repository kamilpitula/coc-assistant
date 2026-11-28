namespace CocAssistant.ScenarioPreparation.Infrastructure;

/// <summary>
/// Reads Handouts by id from the single Handouts table (ADR 0020) as one projection, scoped to the Campaign through the
/// owning Scene or Item. Descriptions, content, and files are never read.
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

        var rows = await _dbContext.Set<Handout>()
            .AsNoTracking()
            .Where(handout => ids.Contains(handout.Id)
                && ((handout.SceneId != null && _dbContext.Scenes.Any(scene => scene.Id == handout.SceneId && scene.CampaignId == campaignId))
                    || (handout.ItemId != null && _dbContext.Items.Any(item => item.Id == handout.ItemId && item.CampaignId == campaignId))))
            .Select(handout => new { handout.Id, handout.Title, handout.SceneId, handout.ItemId })
            .ToListAsync(cancellationToken);
        return rows
            .Select(row => new HandoutIdentity(row.Id, row.Title, row.SceneId != null ? MentionOwnerType.Scene : MentionOwnerType.Item, row.SceneId ?? row.ItemId!.Value))
            .ToList();
    }
}
